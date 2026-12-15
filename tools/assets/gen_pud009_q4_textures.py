"""Generate PUD-009 Pearlescent Q4 UV textures (2048x2048 sRGB BaseColor + 1024x1024 Non-Color ORM).

Revision 03:
- Preserves the approved-direction pastel palette (#E7EEF2, #B6DED8, #D7C8EB, #F5E7CD),
  soft rosy-pink cheeks, and congenital pearl flank waves & dots.
- Calibrated for BODY_CENTER.z = 0.200 and the substantially forward-placed side fins
  (so flank waves & dots flow naturally out from behind the side fin, matching Sheet 09).
- Exports `eval_body_base_srgb(pos_x, pos_y, pos_z)` so rounded feet blend seamlessly into
  the exact adjacent body color.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
TEX_DIR = ROOT / "assets/creature/materials/textures/puddlim/pud009-q4"
TEX_BASE = TEX_DIR / "T_Puddlim_PUD-009-Q4_BaseColor.png"
TEX_ORM = TEX_DIR / "T_Puddlim_PUD-009-Q4_ORM.png"


def hex_to_srgb_u8(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def lerp_rgb(a: np.ndarray, b: np.ndarray, t: np.ndarray) -> np.ndarray:
    t_c = np.clip(t, 0.0, 1.0)[..., None]
    return a * (1.0 - t_c) + b * t_c


def composite_mask_u8(
    base_img,
    mask_f: np.ndarray,
    rgb_u8: tuple[int, int, int],
    opacity: float = 1.0,
    blur_px: float = 0.0,
):
    from PIL import Image, ImageFilter

    m_u8 = np.clip(mask_f * 255.0, 0.0, 255.0).astype(np.uint8)
    m_img = Image.fromarray(m_u8, mode="L")
    if blur_px > 0.0:
        m_img = m_img.filter(ImageFilter.GaussianBlur(radius=blur_px))
    if opacity < 1.0:
        m_img = m_img.point(lambda a: int(round(a * opacity)))
    return Image.composite(Image.new("RGB", base_img.size, rgb_u8), base_img, m_img)


def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    """Supports both ascending (edge0 < edge1) and descending (edge0 > edge1) transitions."""
    if edge0 < edge1:
        t = np.clip((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    else:
        t = np.clip((edge0 - x) / (edge0 - edge1), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def sample_bezier(p0, p1, p2, p3, w0, w1, w2, w3, n: int = 40) -> list[tuple[float, float, float]]:
    pts = []
    for i in range(n + 1):
        t = i / n
        mt = 1.0 - t
        u = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
        v = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
        w = mt**3 * w0 + 3 * mt**2 * t * w1 + 3 * mt * t**2 * w2 + t**3 * w3
        pts.append((u, v, w))
    return pts


def polyline_ribbon_mask(
    u: np.ndarray,
    v: np.ndarray,
    pts: list[tuple[float, float, float]],
    aa: float = 0.0038,
) -> np.ndarray:
    """Anti-aliased variable-width ribbon along 2D polyline [(u, v, half_width), ...]."""
    best = np.zeros_like(u, dtype=np.float32)
    for i in range(len(pts) - 1):
        u0, v0, w0 = pts[i]
        u1, v1, w1 = pts[i + 1]
        du = u1 - u0
        dv = v1 - v0
        seg2 = du * du + dv * dv
        if seg2 < 1e-10:
            continue
        t = np.clip(((u - u0) * du + (v - v0) * dv) / seg2, 0.0, 1.0)
        pu = u0 + t * du
        pv = v0 + t * dv
        dist = np.hypot(u - pu, v - pv)
        w = w0 + t * (w1 - w0)
        m = np.clip((w - dist) / aa + 0.5, 0.0, 1.0)
        best = np.maximum(best, m)
    return best


def eval_body_base_srgb(pos_x: np.ndarray, pos_y: np.ndarray, pos_z: np.ndarray) -> np.ndarray:
    """Evaluate PUD-009's continuous pastel body gradient in sRGB [0..255] at any 3D coords.

    Shared by both body texture rasterization and foot-to-body boundary vertex color blending.
    """
    c_ivory = np.array(hex_to_srgb_u8("#E7EEF2"), dtype=np.float32)
    c_face_lav = np.array([216.0, 218.0, 246.0], dtype=np.float32)
    c_mint = np.array(hex_to_srgb_u8("#B6DED8"), dtype=np.float32)
    c_mint_rich = np.array([174.0, 224.0, 218.0], dtype=np.float32)
    c_lav = np.array(hex_to_srgb_u8("#D7C8EB"), dtype=np.float32)
    c_lav_deep = np.array([196.0, 174.0, 232.0], dtype=np.float32)
    c_champagne = np.array(hex_to_srgb_u8("#F5E7CD"), dtype=np.float32)

    base = np.broadcast_to(c_ivory, pos_x.shape + (3,)).copy()

    # 1. Front snout/face: cool opalescent periwinkle-lavender
    face_w = np.exp(-((pos_y + 0.28) ** 2 / (2.0 * 0.16**2))) * 0.90
    base = lerp_rgb(base, c_face_lav, face_w)

    # 2. Mid-front dorsal & shoulder band: luminous pastel aqua-mint (#B6DED8)
    mint_band = np.exp(-((pos_y + 0.075) ** 2 / (2.0 * 0.135**2)))
    mint_height = smoothstep(0.05, 0.20, pos_z)
    mint_w = np.clip(mint_band * (0.55 + 0.45 * mint_height), 0.0, 1.0)
    base = lerp_rgb(base, c_mint, mint_w * 0.72)
    base = lerp_rgb(base, c_mint_rich, mint_w * 0.42)

    # 3. Rear half / rump / lower flanks: dreamy pastel orchid-lavender (#D7C8EB)
    rear_t = smoothstep(-0.01, 0.18, pos_y)
    base = lerp_rgb(base, c_lav, rear_t * 0.92)
    rump_deep = smoothstep(0.07, 0.27, pos_y) * smoothstep(0.35, 0.12, pos_z)
    base = lerp_rgb(base, c_lav_deep, rump_deep * 0.58)

    # 4. Subtle warm champagne-pearl undertone along lower belly
    belly_w = smoothstep(0.15, 0.05, pos_z) * np.exp(-((pos_y + 0.02) ** 2 / (2.0 * 0.25**2)))
    base = lerp_rgb(base, c_champagne, belly_w * 0.18)
    return base


def generate(npz_path: Path) -> None:
    from PIL import Image

    TEX_DIR.mkdir(parents=True, exist_ok=True)
    data = np.load(npz_path)
    pos_x = data["pos_x"]
    pos_y = data["pos_y"]
    pos_z = data["pos_z"]
    covered = data["covered"]
    res = pos_x.shape[0]

    c_pearl_mark = np.array([248.0, 246.0, 253.0], dtype=np.float32)
    base = eval_body_base_srgb(pos_x, pos_y, pos_z)

    # 5. Congenital pearl markings on BOTH flanks flowing naturally from behind the forward-placed side fins
    abs_x = np.abs(pos_x)
    flank_mask = (
        smoothstep(0.105, 0.155, abs_x)
        * smoothstep(-0.11, -0.05, pos_y)
        * smoothstep(0.34, 0.28, pos_y)
    )

    # Calibrated for BODY_CENTER.z = 0.200; waves start right behind the forward side fin (~y = -0.08)
    upper_wave_pts = sample_bezier(
        (-0.060, 0.158), (0.045, 0.175), (0.145, 0.285), (0.305, 0.185),
        0.0065, 0.020, 0.023, 0.0060, n=44,
    )
    upper_wave = polyline_ribbon_mask(pos_y, pos_z, upper_wave_pts, aa=0.0035)

    lower_wave_pts = sample_bezier(
        (-0.040, 0.114), (0.060, 0.118), (0.160, 0.218), (0.290, 0.152),
        0.0040, 0.0072, 0.0080, 0.0038, n=44,
    )
    lower_wave = polyline_ribbon_mask(pos_y, pos_z, lower_wave_pts, aa=0.0030)

    dots = np.zeros_like(pos_x, dtype=np.float32)
    dot_specs = [
        (-0.032, 0.278, 0.0140, 0.0130),
        (0.048, 0.286, 0.0200, 0.0175),
        (0.132, 0.298, 0.0155, 0.0105),
        (0.202, 0.130, 0.0175, 0.0160),
    ]
    for dy_c, dz_c, ry, rz in dot_specs:
        d = np.hypot((pos_y - dy_c) / ry, (pos_z - dz_c) / rz)
        dots = np.maximum(dots, np.clip((1.0 - d) / 0.14 + 0.5, 0.0, 1.0))

    pearl_mark_mask = np.clip(np.maximum(np.maximum(upper_wave, lower_wave), dots) * flank_mask, 0.0, 1.0)
    base = lerp_rgb(base, c_pearl_mark, pearl_mark_mask * 0.88)

    # Edge-dilate uncovered UV gutter pixels (4 iterations) BEFORE Pillow Gaussian blush
    img_u8 = np.clip(base, 0, 255).astype(np.uint8)
    valid = covered.copy()
    for _ in range(4):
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

    up_base = Image.fromarray(img_u8, mode="RGB")

    # 6. Soft flush rosy-pink blush cheeks on the FRONT face (pos_y < -0.15)
    front_side = smoothstep(-0.15, -0.23, pos_y)
    cheek_l = np.hypot((pos_x - 0.140) / 0.036, (pos_z - 0.158) / 0.036)
    cheek_r = np.hypot((pos_x + 0.140) / 0.036, (pos_z - 0.158) / 0.036)
    cheek_mask = np.clip((1.0 - np.minimum(cheek_l, cheek_r)) * 3.5, 0.0, 1.0) * front_side
    up_base = composite_mask_u8(
        up_base,
        cheek_mask,
        rgb_u8=(255, 160, 174),
        opacity=0.88,
        blur_px=11.0,
    )

    up_base.save(TEX_BASE, format="PNG")

    # 7. 1024x1024 Non-Color ORM map (R=AO, G=Roughness, B=Metallic)
    ao_f = np.clip(0.88 + 0.12 * smoothstep(0.05, 0.21, pos_z), 0.86, 1.0)
    rough_f = np.full((res, res), 0.50, dtype=np.float32)
    rough_f = rough_f * (1.0 - pearl_mark_mask * 0.30)
    rough_f = rough_f + cheek_mask * 0.10
    rough_f = np.clip(rough_f, 0.34, 0.64)
    metal_f = np.zeros((res, res), dtype=np.float32)

    orm_u8 = np.stack(
        [
            np.clip(ao_f * 255.0, 0, 255).astype(np.uint8),
            np.clip(rough_f * 255.0, 0, 255).astype(np.uint8),
            np.clip(metal_f * 255.0, 0, 255).astype(np.uint8),
        ],
        axis=-1,
    )
    orm_img = Image.fromarray(orm_u8, mode="RGB").resize((1024, 1024), Image.Resampling.LANCZOS)
    orm_img.save(TEX_ORM, format="PNG")
    print(f"Generated {TEX_BASE} ({up_base.size}) and {TEX_ORM} ({orm_img.size})")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--npz", required=True, help="Path to UV->3D lookup .npz")
    args = ap.parse_args()
    generate(Path(args.npz))


if __name__ == "__main__":
    main()
