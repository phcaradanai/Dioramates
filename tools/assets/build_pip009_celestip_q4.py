"""Build PIP-009 Celestip Q4 (Pipkin Family Legendary-First Golden Base Pilot).

Reuses:
  - Approved Pipkin R2 rounded body, grounded feet, Signature Eyes & mouth
  - Approved CUR-010 Aurorabloom Q4 Candidate C `Mat_CUR-010-Q4_Crystal` (`aurora_opal_gem`)

Rebuilds with high-fidelity faceted gemstone & UV surface techniques:
  - Broad, plump leaf-shaped faceted gemstone ears (`PIP-009-Q4_ear_l/r`)
  - Faceted gemstone forehead buds (`PIP-009-Q4_bud_l/r`)
  - 3-petal faceted gemstone tail fan (`PIP-009-Q4_tail_main/top/side`)
  - 2048x2048 sRGB UV body texture (`T_Pipkin_PIP-009-Q4_BaseColor.png`):
      mint-aqua (#B9DFD5) -> pale pearl-blue (#E4EAF5) -> pastel lavender (#DCC6F0),
      arched cream belly patch + 5-petal lavender flower, flush coral blush,
      and 5-pointed butter-yellow stars (#F5DDA5) + twinkle dots
  - 1024x1024 Non-Color ORM texture (`T_Pipkin_PIP-009-Q4_ORM.png`)
"""

from __future__ import annotations

import math
import os
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Vector

ROOT = Path(__file__).resolve().parents[2]
PIP_R2_BLEND = ROOT / "assets/creature/variants/pipkin/PIP-009-celestip-r2/PIP-009-r2-source.blend"
CUR10_Q4_BLEND = ROOT / "assets/creature/variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.blend"

OUT_DIR = ROOT / "assets/creature/variants/pipkin/PIP-009-celestip-q4"
OUT_BLEND = OUT_DIR / "PIP-009-q4-source.blend"
OUT_GLB = OUT_DIR / "PIP-009-q4-source.glb"

TEX_DIR = ROOT / "assets/creature/materials/textures/pipkin/pip009-q4"
TEX_BASE = TEX_DIR / "T_Pipkin_PIP-009-Q4_BaseColor.png"
TEX_ORM = TEX_DIR / "T_Pipkin_PIP-009-Q4_ORM.png"
TEX_EYE = TEX_DIR / "T_Pipkin_PIP-009-Q4_Eye.png"


def hex_to_rgb01(h: str) -> tuple[float, float, float]:
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))  # type: ignore[return-value]


def hex_to_srgb_u8(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def srgb_to_linear_rgb(rgb: tuple[float, float, float]) -> tuple[float, float, float]:
    out = []
    for c in rgb:
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (out[0], out[1], out[2])


def lerp_rgb(a: np.ndarray, b: np.ndarray, t: np.ndarray) -> np.ndarray:
    t_c = np.clip(t, 0.0, 1.0)[..., None]
    return a * (1.0 - t_c) + b * t_c


def save_rgb_u8_via_blender(path: Path, arr_u8: np.ndarray, colorspace: str) -> None:
    """Save an (H, W, 3) uint8 top-down array to PNG via Blender's image API."""
    h, w, _ = arr_u8.shape
    flipped = np.flipud(arr_u8).astype(np.float32) / 255.0
    rgba = np.concatenate([flipped, np.ones((h, w, 1), dtype=np.float32)], axis=-1)
    img = bpy.data.images.new(name=path.stem, width=w, height=h, alpha=False)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = str(path)
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def star5_mask(du: np.ndarray, dv: np.ndarray, r_outer: float, r_inner: float, rot_deg: float) -> np.ndarray:
    """Smooth anti-aliased 5-pointed star mask in local tangent coords (du, dv)."""
    ang = np.arctan2(dv, du) - math.radians(rot_deg - 90.0)
    r = np.hypot(du, dv)
    # 5-fold polar star boundary with smooth linear interpolation between outer and inner radii
    sector = (ang % (2.0 * math.pi / 5.0)) / (2.0 * math.pi / 5.0)  # 0..1
    tri = 1.0 - np.abs(2.0 * sector - 1.0)  # 1 at tip, 0 at valley
    r_bound = r_inner + (r_outer - r_inner) * (tri ** 1.15)
    aa = max(r_outer * 0.045, 0.0012)
    return np.clip((r_bound - r) / aa + 0.5, 0.0, 1.0)


def flower5_mask(dx: np.ndarray, dz: np.ndarray, petal_dist: float, petal_rx: float, petal_ry: float) -> np.ndarray:
    """Smooth 5-petal lavender blossom mask on the front chest."""
    acc = np.zeros_like(dx, dtype=np.float32)
    for i in range(5):
        ang = math.radians(i * 72.0 - 90.0)
        cx = petal_dist * math.cos(ang)
        cz = petal_dist * math.sin(ang)
        ux = dx - cx
        uz = dz - cz
        ca, sa = math.cos(ang), math.sin(ang)
        # Local petal axes: radial axis along petal_ry, tangential along petal_rx
        along = ux * ca + uz * sa
        across = -ux * sa + uz * ca
        # Soft heart/teardrop fullness toward outer tip
        taper = 0.80 + 0.25 * np.clip(along / max(petal_ry, 1e-5), -1.0, 1.0)
        d = np.hypot(across / (petal_rx * taper), along / petal_ry)
        acc = np.maximum(acc, np.clip((1.0 - d) / 0.09 + 0.5, 0.0, 1.0))
    return acc


def rasterize_body_textures(body_obj: bpy.types.Object) -> None:
    """Rasterize 2048x2048 sRGB BaseColor and 1024x1024 Non-Color ORM by
    barycentric sampling of PIP-009_body's actual UV->3D positions."""
    TEX_DIR.mkdir(parents=True, exist_ok=True)
    res = 2048
    mesh = body_obj.data
    uv_layer = mesh.uv_layers.active.data

    pos_x = np.zeros((res, res), dtype=np.float32)
    pos_y = np.zeros((res, res), dtype=np.float32)
    pos_z = np.zeros((res, res), dtype=np.float32)
    covered = np.zeros((res, res), dtype=bool)

    # Triangulate polygons via bmesh in memory (no mesh mutation)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    uv_bm = bm.loops.layers.uv.active

    for f in bm.faces:
        if len(f.loops) != 3:
            continue
        l0, l1, l2 = f.loops[0], f.loops[1], f.loops[2]
        uv0 = l0[uv_bm].uv
        uv1 = l1[uv_bm].uv
        uv2 = l2[uv_bm].uv
        p0, p1, p2 = l0.vert.co, l1.vert.co, l2.vert.co

        # Pixel coordinates (v flipped for image top-down)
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

    # Palette colors (sRGB 0..255)
    c_ice = np.array(hex_to_srgb_u8("#E4EAF5"), dtype=np.float32)
    c_mint = np.array(hex_to_srgb_u8("#B9DFD5"), dtype=np.float32)
    c_lav = np.array(hex_to_srgb_u8("#DCC6F0"), dtype=np.float32)
    c_lav_deep = np.array(hex_to_srgb_u8("#D2B6EC"), dtype=np.float32)
    c_cream = np.array([250.0, 246.0, 244.0], dtype=np.float32)
    c_blush = np.array([247.0, 179.0, 190.0], dtype=np.float32)
    c_flower = np.array([203.0, 169.0, 235.0], dtype=np.float32)
    c_flower_ctr = np.array([245.0, 232.0, 252.0], dtype=np.float32)
    c_star = np.array(hex_to_srgb_u8("#F5DDA5"), dtype=np.float32)
    c_star_sm = np.array([251.0, 239.0, 192.0], dtype=np.float32)
    c_sparkle = np.array([254.0, 252.0, 245.0], dtype=np.float32)

    # Smooth 3D pastel aurora gradient matching reference
    base = np.broadcast_to(c_ice, (res, res, 3)).copy()

    # Mint-aqua sweep across upper-left crown & mid-flanks (pos_x < 0 or upper back)
    mint_field = np.exp(-((pos_x + 0.16) ** 2 / (2 * 0.18**2) + (pos_z - 0.38) ** 2 / (2 * 0.18**2)))
    mint_back = np.exp(-((pos_y - 0.12) ** 2 / (2 * 0.22**2) + (pos_z - 0.41) ** 2 / (2 * 0.16**2)))
    mint_w = np.clip(0.85 * mint_field + 0.45 * mint_back, 0.0, 0.88)
    base = lerp_rgb(base, c_mint, mint_w)

    # Pastel orchid-lavender sweep across lower-left / rear hip & lower back
    lav_hip = np.exp(-((pos_x + 0.14) ** 2 / (2 * 0.20**2) + (pos_y - 0.08) ** 2 / (2 * 0.22**2) + (pos_z - 0.16) ** 2 / (2 * 0.14**2)))
    lav_right_low = np.exp(-((pos_x - 0.17) ** 2 / (2 * 0.18**2) + (pos_z - 0.14) ** 2 / (2 * 0.13**2)))
    lav_w = np.clip(0.95 * lav_hip + 0.45 * lav_right_low, 0.0, 0.92)
    base = lerp_rgb(base, c_lav, lav_w)

    # Extra soft lavender depth right under tail root
    tail_glow = np.exp(-((pos_x) ** 2 / (2 * 0.14**2) + (pos_y - 0.23) ** 2 / (2 * 0.12**2) + (pos_z - 0.17) ** 2 / (2 * 0.12**2)))
    base = lerp_rgb(base, c_lav_deep, np.clip(tail_glow * 0.72, 0.0, 0.72))

    # Arched Cream Belly Patch on lower front chest (pos_y < 0)
    belly_d2 = (pos_x / 0.125) ** 2 + ((pos_z - 0.148) / 0.126) ** 2
    front_mask = np.clip((-pos_y - 0.12) / 0.08, 0.0, 1.0)
    belly_alpha = np.clip((1.0 - belly_d2) * 5.0, 0.0, 1.0) * front_mask
    base = lerp_rgb(base, c_cream, belly_alpha)

    # Flush coral-pink cheeks (below-outside eyes, pos_y < 0)
    for sx in (-1.0, 1.0):
        cd2 = ((pos_x - sx * 0.155) / 0.044) ** 2 + ((pos_z - 0.256) / 0.030) ** 2
        cmask = np.clip((-pos_y - 0.14) / 0.06, 0.0, 1.0)
        calpha = np.clip((1.0 - cd2) * 3.8, 0.0, 1.0) * cmask * 0.88
        base = lerp_rgb(base, c_blush, calpha)

    # 5-petal lavender belly flower (projected onto front chest centered at x=0, z=0.172)
    f_val = flower5_mask(pos_x, pos_z - 0.172, petal_dist=0.021, petal_rx=0.0135, petal_ry=0.019) * (pos_y < -0.18)
    base = lerp_rgb(base, c_flower, f_val * 0.92)

    # Tiny pale-lilac flower center dot
    fctr_d2 = (pos_x / 0.011) ** 2 + ((pos_z - 0.172) / 0.011) ** 2
    fctr_a = np.clip((1.0 - fctr_d2) * 4.0, 0.0, 1.0) * (pos_y < -0.18)
    base = lerp_rgb(base, c_flower_ctr, fctr_a)

    # Left flank (reference-facing side, pos_x < -0.12) Golden Stars & Sparkles
    left_flank = pos_x < -0.12
    phi = np.arctan2(pos_y, -pos_x)  # 0 = pure left (-X), -0.5 = front-left, +0.5 = rear-left

    def apply_flank_star(
        phi_c: float, z_c: float, r_m: float, rot_deg: float, color: np.ndarray, side_mask: np.ndarray, phi_arr: np.ndarray
    ) -> None:
        nonlocal base
        du = (phi_arr - phi_c) * 0.275
        dv = pos_z - z_c
        sv_val = star5_mask(du, dv, r_outer=r_m, r_inner=r_m * 0.52, rot_deg=rot_deg) * side_mask
        base = lerp_rgb(base, color, sv_val * 0.96)

    # Main star on left hip + smaller companion star + twinkle dots (matching ref_celestip_crop.png)
    apply_flank_star(phi_c=-0.22, z_c=0.225, r_m=0.039, rot_deg=-8.0, color=c_star, side_mask=left_flank, phi_arr=phi)
    apply_flank_star(phi_c=-0.40, z_c=0.172, r_m=0.021, rot_deg=12.0, color=c_star_sm, side_mask=left_flank, phi_arr=phi)

    # Opposite right flank subtle matching star accent for 360-deg completeness
    right_flank = pos_x > 0.12
    phi_r = np.arctan2(pos_y, pos_x)
    apply_flank_star(phi_c=0.05, z_c=0.220, r_m=0.030, rot_deg=10.0, color=c_star_sm, side_mask=right_flank, phi_arr=phi_r)

    # Tiny soft white/cream sparkle dots on left flank
    for sp_phi, sp_z, sp_r in [(-0.02, 0.290, 0.0085), (0.14, 0.255, 0.007), (-0.18, 0.148, 0.0065)]:
        du = (phi - sp_phi) * 0.275
        dv = pos_z - sp_z
        d2 = (du / sp_r) ** 2 + (dv / sp_r) ** 2
        sa = np.clip((1.0 - d2) * 3.0, 0.0, 1.0) * left_flank * 0.90
        base = lerp_rgb(base, c_sparkle, sa)

    # Edge-dilate uncovered UV gutter pixels (3 iterations max so neighboring UV islands never bleed)
    img_u8 = np.clip(base, 0, 255).astype(np.uint8)
    valid = covered.copy()
    for _ in range(3):
        if np.all(valid):
            break
        padded_img = np.pad(img_u8, ((1, 1), (1, 1), (0, 0)), mode="edge")
        padded_val = np.pad(valid, ((1, 1), (1, 1)), mode="constant", constant_values=False)
        need = ~valid
        acc = np.zeros_like(img_u8, dtype=np.float32)
        cnt = np.zeros((res, res), dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nv = padded_val[1 + dy : 1 + dy + res, 1 + dx : 1 + dx + res]
            ni = padded_img[1 + dy : 1 + dy + res, 1 + dx : 1 + dx + res]
            m = need & nv
            acc[m] += ni[m]
            cnt[m] += 1.0
        fill_m = need & (cnt > 0)
        img_u8[fill_m] = (acc[fill_m] / cnt[fill_m, None]).astype(np.uint8)
        valid[fill_m] = True

    save_rgb_u8_via_blender(TEX_BASE, img_u8, "sRGB")

    # Build 1024x1024 Non-Color ORM (R=AO 0.96..1.0, G=Roughness 0.68..0.73 subtle micro-variation, B=0)
    orm_res = 1024
    rng = np.random.default_rng(42)
    noise = rng.normal(0.0, 0.012, size=(orm_res, orm_res)).astype(np.float32)
    rough = np.clip((0.70 + noise) * 255.0, 0, 255).astype(np.uint8)
    ao = np.full((orm_res, orm_res), 250, dtype=np.uint8)
    met = np.zeros((orm_res, orm_res), dtype=np.uint8)
    orm = np.stack([ao, rough, met], axis=-1)
    save_rgb_u8_via_blender(TEX_ORM, orm, "Non-Color")


def create_faceted_gem_petal(
    name: str,
    length: float,
    max_width: float,
    max_thickness: float,
    curve_back: float,
    bevel_width: float,
    color_fn,
    collection: bpy.types.Collection,
) -> bpy.types.Object:
    """Create a plump, leaf-shaped faceted gemstone mesh with sharp facet planes,
    1-segment micro-bevel, UV unwrap, and smooth linear vertex colors (`Col`)."""
    bm = bmesh.new()

    # Stations along Z from root (0.0) to apex (1.0)
    # Broad plump leaf-gemstone silhouette matching ref_celestip_crop.png
    stations = [
        (0.00, 0.42, 0.56, 0.000),
        (0.12, 0.68, 0.78, 0.005),
        (0.28, 0.92, 0.96, 0.012),
        (0.48, 1.00, 1.00, 0.018),
        (0.68, 0.86, 0.86, 0.022),
        (0.84, 0.56, 0.58, 0.020),
        (0.95, 0.24, 0.28, 0.012),
    ]
    n_sides = 8  # Octagonal gemstone cross-section -> crisp faceted front/back ridges!

    rings: list[list[bmesh.types.BMVert]] = []
    for t_z, w_s, th_s, y_off in stations:
        z = t_z * length
        rx = 0.5 * max_width * w_s
        ry = 0.5 * max_thickness * th_s
        ring = []
        for i in range(n_sides):
            ang = (i / n_sides) * 2.0 * math.pi
            # Slight front-ridge prominence at ang = -pi/2 (-Y) and +pi/2 (+Y)
            x = rx * math.cos(ang)
            y = ry * math.sin(ang) + y_off * curve_back
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)

    # Bottom cap center & softly pointed apex vertex
    v_bot = bm.verts.new((0.0, 0.0, -0.015 * length))
    v_top = bm.verts.new((0.0, 0.008 * curve_back, length))

    for v in rings[0]:
        pass
    for i in range(n_sides):
        ni = (i + 1) % n_sides
        bm.faces.new((v_bot, rings[0][ni], rings[0][i]))

    for r_idx in range(len(rings) - 1):
        r0 = rings[r_idx]
        r1 = rings[r_idx + 1]
        for i in range(n_sides):
            ni = (i + 1) % n_sides
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    top_ring = rings[-1]
    for i in range(n_sides):
        ni = (i + 1) % n_sides
        bm.faces.new((top_ring[i], top_ring[ni], v_top))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])

    # Fine 1-segment bevel on non-tiny edges so small buds never pinch degenerate tip tris
    if bevel_width > 0.0:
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

    # Flat shading on gemstone facets for crisp crystal light planes
    for f in bm.faces:
        f.smooth = False

    # Build Color Attribute `Col` (BYTE_COLOR linear-safe / float sRGB->linear)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    # Add UVMap via spherical/box-like projection
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)

    # Add clean per-face tangent-plane UV projection (guaranteed non-zero UV area on every face)
    uv_layer = mesh.uv_layers.new(name="UVMap")
    # Match CUR-010-Q4_Crystal's exact ShaderNodeVertexColor layer_name='Color'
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
            rgb_srgb = color_fn(co.x / max(max_width * 0.5, 1e-5), co.y / max(max_thickness * 0.5, 1e-5), nz)
            lin = srgb_to_linear_rgb(rgb_srgb)
            col_attr.data[li].color = (lin[0], lin[1], lin[2], 1.0)

    return obj


def ear_color_fn(nx: float, ny: float, nz: float) -> tuple[float, float, float]:
    """Rich pastel mint-aqua lower ear -> luminous orchid-lavender upper ear."""
    c_mint = hex_to_rgb01("#A4DACD")
    c_ice = hex_to_rgb01("#DAE5F6")
    c_lav = hex_to_rgb01("#D0B4EE")
    c_tip = hex_to_rgb01("#DFBCF8")

    t_ice = max(0.0, min(1.0, (nz - 0.12) * 1.4))
    base = [c_mint[i] * (1.0 - t_ice) + c_ice[i] * t_ice for i in range(3)]
    t_lav = max(0.0, min(1.0, (nz - 0.34) / 0.40))
    out = [base[i] * (1.0 - t_lav) + c_lav[i] * t_lav for i in range(3)]
    t_tip = max(0.0, min(1.0, (nz - 0.74) / 0.26))
    return tuple(out[i] * (1.0 - t_tip) + c_tip[i] * t_tip for i in range(3))  # type: ignore[return-value]


def bud_color_fn(nx: float, ny: float, nz: float) -> tuple[float, float, float]:
    c_ice = hex_to_rgb01("#CDE1F7")
    c_lav = hex_to_rgb01("#D5B6F2")
    t = max(0.0, min(1.0, (nz - 0.22) / 0.65))
    return tuple(c_ice[i] * (1.0 - t) + c_lav[i] * t for i in range(3))  # type: ignore[return-value]


def tail_color_fn(nx: float, ny: float, nz: float) -> tuple[float, float, float]:
    c_ice = hex_to_rgb01("#E0E4F6")
    c_lav = hex_to_rgb01("#D6ACEF")
    c_rose = hex_to_rgb01("#E4B0EA")
    t1 = max(0.0, min(1.0, nz / 0.60))
    mid = [c_ice[i] * (1.0 - t1) + c_lav[i] * t1 for i in range(3)]
    t2 = max(0.0, min(1.0, (nz - 0.52) / 0.48))
    return tuple(mid[i] * (1.0 - t2) + c_rose[i] * t2 for i in range(3))  # type: ignore[return-value]


def make_body_material(tex_base_path: Path, tex_orm_path: Path) -> bpy.types.Material:
    mat = bpy.data.materials.new("Mat_PIP-009-Q4_Body")
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.70
    bsdf.inputs["IOR"].default_value = 1.48
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.20
        bsdf.inputs["Sheen Roughness"].default_value = 0.45
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.08
        bsdf.inputs["Coat Roughness"].default_value = 0.28
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.05
        bsdf.inputs["Subsurface Scale"].default_value = 0.012

    tex_col = nt.nodes.new("ShaderNodeTexImage")
    img_col = bpy.data.images.load(str(tex_base_path), check_existing=True)
    img_col.colorspace_settings.name = "sRGB"
    tex_col.image = img_col
    tex_col.location = (-420, 220)
    nt.links.new(tex_col.outputs["Color"], bsdf.inputs["Base Color"])

    tex_orm = nt.nodes.new("ShaderNodeTexImage")
    img_orm = bpy.data.images.load(str(tex_orm_path), check_existing=True)
    img_orm.colorspace_settings.name = "Non-Color"
    tex_orm.image = img_orm
    tex_orm.location = (-640, -140)

    sep = nt.nodes.new("ShaderNodeSeparateColor")
    sep.location = (-340, -140)
    nt.links.new(tex_orm.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    return mat


def make_feet_material() -> bpy.types.Material:
    mat = bpy.data.materials.new("Mat_PIP-009-Q4_Feet")
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    lin = srgb_to_linear_rgb(hex_to_rgb01("#DFD1F2"))
    bsdf.inputs["Base Color"].default_value = (lin[0], lin[1], lin[2], 1.0)
    bsdf.inputs["Roughness"].default_value = 0.72
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.18
    return mat


def build() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    TEX_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Open Pipkin R2 source to inherit body, feet, Signature Eyes, mouth & sockets
    bpy.ops.wm.open_mainfile(filepath=str(PIP_R2_BLEND))

    # Append approved Mat_CUR-010-Q4_Crystal (Candidate C aurora_opal_gem) from CUR-010 Q4
    with bpy.data.libraries.load(str(CUR10_Q4_BLEND), link=False) as (data_from, data_to):
        data_to.materials = [m for m in data_from.materials if m == "Mat_CUR-010-Q4_Crystal"]

    crystal_mat = bpy.data.materials.get("Mat_CUR-010-Q4_Crystal")
    assert crystal_mat is not None, "Failed to append Mat_CUR-010-Q4_Crystal from CUR-010 Q4!"
    crystal_mat.name = "Mat_PIP-009-Q4_Crystal"

    # Remove rejected R2 crystal parts & protruding cheeks (replaced by flush UV blush)
    remove_names = [
        "PIP-009-R2_bud_l",
        "PIP-009-R2_bud_r",
        "PIP-009-R2_ear_l",
        "PIP-009-R2_ear_r",
        "PIP-009-R2_tail_0",
        "PIP-009-R2_tail_1",
        "PIP-009-R2_tail_2",
        "PIP-009_cheek_l",
        "PIP-009_cheek_r",
    ]
    for rname in remove_names:
        obj = bpy.data.objects.get(rname)
        if obj is not None:
            bpy.data.objects.remove(obj, do_unlink=True)

    body_obj = bpy.data.objects["PIP-009_body"]
    col = body_obj.users_collection[0]

    # 2. Generate 2048x2048 BaseColor + 1024x1024 ORM textures on PIP-009_body UV
    rasterize_body_textures(body_obj)

    body_mat = make_body_material(TEX_BASE, TEX_ORM)
    body_obj.data.materials.clear()
    body_obj.data.materials.append(body_mat)

    feet_mat = make_feet_material()
    for fname in ("PIP-009_foot_l", "PIP-009_foot_r"):
        fobj = bpy.data.objects[fname]
        fobj.data.materials.clear()
        fobj.data.materials.append(feet_mat)

    # 3. Copy Eye texture cleanly into pip009-q4 folder if packed in R2
    for img in bpy.data.images:
        if "SigEye" in img.name or "Eye" in img.name:
            if img.packed_file is not None:
                TEX_EYE.write_bytes(img.packed_file.data)
                img.unpack(method="REMOVE")
            img.filepath = str(TEX_EYE)
            img.colorspace_settings.name = "sRGB"

    # 4. Build broad leaf-shaped faceted gemstone ears (flared OUTWARD at +/-26 deg around Y)
    for side, sx, roll_deg in [("l", -1.0, -26.0), ("r", 1.0, 26.0)]:
        ear = create_faceted_gem_petal(
            name=f"PIP-009-Q4_ear_{side}",
            length=0.340,
            max_width=0.220,
            max_thickness=0.125,
            curve_back=0.7,
            bevel_width=0.0030,
            color_fn=ear_color_fn,
            collection=col,
        )
        # Seat cleanly into crown (~4 cm overlap into upper dome, separated cleanly at center)
        ear.location = (sx * 0.128, 0.014, 0.456)
        ear.rotation_euler = Euler((math.radians(-6.0), math.radians(roll_deg), math.radians(sx * -10.0)), "XYZ")
        ear.data.materials.append(crystal_mat)

    # 5. Build faceted gemstone forehead buds (between the ears, tilted slightly outward)
    for side, sx, roll_deg in [("l", -1.0, -12.0), ("r", 1.0, 12.0)]:
        bud = create_faceted_gem_petal(
            name=f"PIP-009-Q4_bud_{side}",
            length=0.095,
            max_width=0.056,
            max_thickness=0.048,
            curve_back=0.3,
            bevel_width=0.0014,
            color_fn=bud_color_fn,
            collection=col,
        )
        bud.location = (sx * 0.068, -0.145, 0.492)
        bud.rotation_euler = Euler((math.radians(-20.0), math.radians(roll_deg), math.radians(sx * -8.0)), "XYZ")
        bud.data.materials.append(crystal_mat)

    # 6. Build 3-petal faceted gemstone tail fan (bold burst visible in 3/4 & side views)
    tail_specs = [
        ("PIP-009-Q4_tail_main", 0.285, 0.175, 0.098, (-0.006, 0.242, 0.190), (-52.0, -6.0, 4.0)),
        ("PIP-009-Q4_tail_top", 0.235, 0.142, 0.084, (-0.018, 0.236, 0.228), (-24.0, -12.0, -4.0)),
        ("PIP-009-Q4_tail_side", 0.195, 0.122, 0.074, (0.038, 0.238, 0.174), (-74.0, 14.0, 14.0)),
    ]
    for tname, tlen, tw, tth, tloc, trot in tail_specs:
        tobj = create_faceted_gem_petal(
            name=tname,
            length=tlen,
            max_width=tw,
            max_thickness=tth,
            curve_back=0.4,
            bevel_width=0.0022,
            color_fn=tail_color_fn,
            collection=col,
        )
        tobj.location = tloc
        tobj.rotation_euler = Euler(tuple(math.radians(a) for a in trot), "XYZ")
        tobj.data.materials.append(crystal_mat)

    # Apply transforms cleanly on new parts & keep root/sockets intact
    bpy.context.view_layer.update()
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.name.startswith("PIP-009-Q4_"):
            with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o], selected_editable_objects=[o]):
                bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # Purge unused data-blocks cleanly
    bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)

    # Save blend (pack images so .blend is self-contained, and also keep PNGs on disk)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT_BLEND))

    # Export glTF GLB
    bpy.ops.export_scene.gltf(
        filepath=str(OUT_GLB),
        export_format="GLB",
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_attributes=True,
        export_materials="EXPORT",
    )

    total_tris = sum(len(o.data.polygons) if all(len(p.vertices) == 3 for p in o.data.polygons) else sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
    all_zs = [
        (o.matrix_world @ v.co).z
        for o in bpy.data.objects
        if o.type == "MESH"
        for v in o.data.vertices
    ]
    all_xs = [
        (o.matrix_world @ v.co).x
        for o in bpy.data.objects
        if o.type == "MESH"
        for v in o.data.vertices
    ]
    all_ys = [
        (o.matrix_world @ v.co).y
        for o in bpy.data.objects
        if o.type == "MESH"
        for v in o.data.vertices
    ]
    print(f"Saved: {OUT_BLEND.relative_to(ROOT).as_posix()}")
    print(f"Exported: {OUT_GLB.relative_to(ROOT).as_posix()} ({OUT_GLB.stat().st_size:,} bytes)")
    print(
        f"Stats: tris={total_tris:,}, W={(max(all_xs)-min(all_xs))*100:.2f}cm, "
        f"D={(max(all_ys)-min(all_ys))*100:.2f}cm, H={(max(all_zs)-min(all_zs))*100:.2f}cm, min_z={min(all_zs):.4f}m"
    )


if __name__ == "__main__":
    build()
