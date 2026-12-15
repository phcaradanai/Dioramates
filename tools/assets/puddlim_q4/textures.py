"""Generate 2048x2048 sRGB BaseColor + 1024x1024 Non-Color ORM UV textures for PUD-001..PUD-008.

Also exports `eval_variant_body_srgb(variant_id, pos_x, pos_y, pos_z)` so each variant's four
rounded feet sample the exact adjacent belly surface color for seamless organic integration.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]

VARIANT_META = {
    "PUD-001": {
        "slug": "original-puddlim",
        "name": "Original Puddlim",
        "rarity": "common",
        "preset": "matte_vinyl",
        "cheek_rgb": (236, 169, 180),  # #ECA9B4
        "foot_tip_hex": "#A9DCE4",
        "roughness_base": 0.58,
    },
    "PUD-002": {
        "slug": "pebble",
        "name": "Pebble",
        "rarity": "common",
        "preset": "matte_vinyl",
        "cheek_rgb": (221, 174, 159),  # #DDAE9F
        "foot_tip_hex": "#E7DDD0",
        "roughness_base": 0.62,
    },
    "PUD-003": {
        "slug": "lilypad",
        "name": "Lilypad",
        "rarity": "common",
        "preset": "matte_vinyl",
        "cheek_rgb": (232, 182, 186),  # #E8B6BA
        "foot_tip_hex": "#E4EFD5",
        "roughness_base": 0.54,
    },
    "PUD-004": {
        "slug": "axolumi",
        "name": "Axolumi",
        "rarity": "uncommon",
        "preset": "satin_vinyl",
        "cheek_rgb": (244, 156, 176),
        "foot_tip_hex": "#FBECE5",
        "roughness_base": 0.42,
    },
    "PUD-005": {
        "slug": "blue-lagoon",
        "name": "Blue Lagoon",
        "rarity": "uncommon",
        "preset": "satin_vinyl",
        "cheek_rgb": (242, 176, 168),  # #F2B0A8
        "foot_tip_hex": "#D8EFE8",
        "roughness_base": 0.40,
    },
    "PUD-006": {
        "slug": "coralfin",
        "name": "Coralfin",
        "rarity": "rare",
        "preset": "matte_vinyl",
        "cheek_rgb": (236, 146, 140),
        "foot_tip_hex": "#F7E2CC",
        "roughness_base": 0.54,
    },
    "PUD-007": {
        "slug": "jellydrop",
        "name": "Jellydrop",
        "rarity": "rare",
        "preset": "pearl_satin",
        "cheek_rgb": (236, 158, 194),
        "foot_tip_hex": "#DCD3F2",
        "roughness_base": 0.34,
    },
    "PUD-008": {
        "slug": "tidehorn",
        "name": "Tidehorn",
        "rarity": "epic",
        "preset": "satin_vinyl",
        "cheek_rgb": (240, 156, 162),
        "foot_tip_hex": "#EFE3CB",
        "roughness_base": 0.40,
    },
}


def hex_to_srgb_arr(h: str) -> np.ndarray:
    h = h.lstrip("#")
    return np.array([int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)], dtype=np.float32)


def lerp_rgb(a: np.ndarray, b: np.ndarray, t: np.ndarray) -> np.ndarray:
    tc = np.clip(t, 0.0, 1.0)[..., None]
    return a * (1.0 - tc) + b * tc


def smoothstep(edge0: float | np.ndarray, edge1: float | np.ndarray, x: np.ndarray) -> np.ndarray:
    denom = edge1 - edge0
    denom_safe = np.where(np.abs(denom) < 1e-8, 1e-8, denom)
    t = np.clip((x - edge0) / denom_safe, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def sample_bezier(p0, p1, p2, p3, w0, w1, w2, w3, n: int = 44) -> list[tuple[float, float, float]]:
    pts = []
    for i in range(n + 1):
        t = i / n
        mt = 1.0 - t
        u = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
        v = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
        w = mt**3 * w0 + 3 * mt**2 * t * w1 + 3 * mt * t**2 * w2 + t**3 * w3
        pts.append((u, v, w))
    return pts


def polyline_ribbon_mask(u: np.ndarray, v: np.ndarray, pts: list[tuple[float, float, float]], aa: float = 0.0036) -> np.ndarray:
    best = np.zeros_like(u, dtype=np.float32)
    for i in range(len(pts) - 1):
        u0, v0, w0 = pts[i]
        u1, v1, w1 = pts[i + 1]
        du, dv = u1 - u0, v1 - v0
        seg2 = du * du + dv * dv
        if seg2 < 1e-10:
            continue
        t = np.clip(((u - u0) * du + (v - v0) * dv) / seg2, 0.0, 1.0)
        dist = np.hypot(u - (u0 + t * du), v - (v0 + t * dv))
        w = w0 + t * (w1 - w0)
        best = np.maximum(best, np.clip((w - dist) / aa + 0.5, 0.0, 1.0))
    return best


def eval_spot_mask(pos_y: np.ndarray, pos_z: np.ndarray, abs_x: np.ndarray, specs: list[tuple[float, float, float, float]]) -> np.ndarray:
    """Cluster of smooth tilted oval markings mirrored symmetrically on both flanks/shoulders."""
    m = np.zeros_like(pos_y, dtype=np.float32)
    lat_mask = smoothstep(0.06, 0.11, abs_x)
    for cy, cz, ry, rz in specs:
        d = np.hypot((pos_y - cy) / ry, (pos_z - cz) / rz)
        m = np.maximum(m, np.clip((1.0 - d) / 0.08 + 0.5, 0.0, 1.0))
    return np.clip(m * lat_mask, 0.0, 1.0)


def eval_variant_body_srgb(variant_id: str, pos_x: np.ndarray, pos_y: np.ndarray, pos_z: np.ndarray) -> np.ndarray:
    """Evaluate base body surface colors (plus soft belly horizon & spot transitions) for foot & body parity."""
    abs_x = np.abs(pos_x)
    shape = pos_x.shape + (3,)

    if variant_id == "PUD-001":
        c_main = hex_to_srgb_arr("#B5DFE6")
        c_pale = hex_to_srgb_arr("#D7F0F0")
        c_deep = hex_to_srgb_arr("#95CEDB")
        base = np.broadcast_to(c_main, shape).copy()
        base = lerp_rgb(base, c_pale, smoothstep(0.16, 0.05, pos_z) * 0.42)
        base = lerp_rgb(base, c_deep, smoothstep(0.08, 0.28, pos_y) * 0.25)
        return base

    if variant_id == "PUD-002":
        c_stone = hex_to_srgb_arr("#D5D0C7")
        c_cream = hex_to_srgb_arr("#EBE1D2")
        c_spot = hex_to_srgb_arr("#9FA5AB")
        base = np.broadcast_to(c_stone, shape).copy()
        base = lerp_rgb(base, c_cream, smoothstep(0.115, 0.045, pos_z) * 0.55)
        spots = eval_spot_mask(
            pos_y, pos_z, abs_x,
            [
                (0.065, 0.282, 0.044, 0.032),
                (0.155, 0.268, 0.024, 0.019),
                (0.005, 0.305, 0.018, 0.014),
                (0.115, 0.312, 0.014, 0.011),
            ],
        )
        return lerp_rgb(base, c_spot, spots * 0.92)

    if variant_id == "PUD-003":
        c_sage = hex_to_srgb_arr("#BCD8AE")
        c_belly = hex_to_srgb_arr("#E5F0D6")
        c_spot = hex_to_srgb_arr("#87B59A")
        base = np.broadcast_to(c_sage, shape).copy()
        # Wavy pale cream-green belly band matching Sheet 03
        wave_z = 0.132 + 0.014 * np.sin((pos_y + 0.04) * 18.0) + 0.018 * smoothstep(-0.15, -0.32, pos_y)
        belly_m = smoothstep(wave_z + 0.010, wave_z - 0.006, pos_z)
        base = lerp_rgb(base, c_belly, belly_m)
        spots = eval_spot_mask(
            pos_y, pos_z, abs_x,
            [
                (0.095, 0.280, 0.040, 0.030),
                (0.175, 0.258, 0.022, 0.017),
                (0.035, 0.295, 0.018, 0.014),
            ],
        )
        return lerp_rgb(base, c_spot, spots * 0.90)

    if variant_id == "PUD-004":
        c_pink = hex_to_srgb_arr("#F1C9D5")
        c_cream = hex_to_srgb_arr("#FBECE5")
        c_rose = hex_to_srgb_arr("#E6AFC1")
        base = np.broadcast_to(c_pink, shape).copy()
        base = lerp_rgb(base, c_rose, smoothstep(0.05, 0.28, pos_y) * 0.25)
        wave_z = 0.128 + 0.015 * np.sin((pos_y + 0.02) * 19.0) + 0.016 * smoothstep(-0.14, -0.32, pos_y)
        belly_m = smoothstep(wave_z + 0.009, wave_z - 0.006, pos_z)
        return lerp_rgb(base, c_cream, belly_m * 0.95)

    if variant_id == "PUD-005":
        c_teal = hex_to_srgb_arr("#90D5D2")
        c_belly = hex_to_srgb_arr("#DDF3ED")
        c_deep = hex_to_srgb_arr("#6DC2CA")
        base = np.broadcast_to(c_teal, shape).copy()
        base = lerp_rgb(base, c_deep, smoothstep(0.20, 0.36, pos_z) * 0.35)
        wave_z = 0.135 + 0.018 * np.sin((pos_y + 0.05) * 16.0) + 0.022 * smoothstep(-0.14, -0.32, pos_y)
        belly_m = smoothstep(wave_z + 0.008, wave_z - 0.006, pos_z)
        return lerp_rgb(base, c_belly, belly_m)

    if variant_id == "PUD-006":
        c_peach = hex_to_srgb_arr("#F1BEAD")
        c_belly = hex_to_srgb_arr("#FFF0DB")
        c_deep = hex_to_srgb_arr("#E6A496")
        base = np.broadcast_to(c_peach, shape).copy()
        base = lerp_rgb(base, c_deep, smoothstep(0.10, 0.30, pos_y) * 0.22)
        wave_z = 0.120 + 0.012 * np.sin((pos_y + 0.02) * 15.0)
        belly_m = smoothstep(wave_z + 0.014, wave_z - 0.010, pos_z)
        return lerp_rgb(base, c_belly, belly_m * 0.72)

    if variant_id == "PUD-007":
        c_peri = hex_to_srgb_arr("#BDC1EE")
        c_deep = hex_to_srgb_arr("#9FA5E2")
        c_lilac = hex_to_srgb_arr("#D7CEEF")
        c_crest = hex_to_srgb_arr("#CED6F6")
        base = np.broadcast_to(c_peri, shape).copy()
        base = lerp_rgb(base, c_deep, smoothstep(0.02, 0.28, pos_y) * 0.56)
        base = lerp_rgb(base, c_crest, smoothstep(0.24, 0.36, pos_z) * smoothstep(0.10, -0.22, pos_y) * 0.34)
        base = lerp_rgb(base, c_lilac, smoothstep(0.14, 0.04, pos_z) * 0.58)
        return base

    if variant_id == "PUD-008":
        c_jade = hex_to_srgb_arr("#A4D3CB")
        c_deep = hex_to_srgb_arr("#7CBBAE")
        c_cream = hex_to_srgb_arr("#F2E8D2")
        base = np.broadcast_to(c_jade, shape).copy()
        base = lerp_rgb(base, c_deep, smoothstep(0.18, 0.36, pos_z) * 0.32)
        wave_z = 0.138 + 0.020 * np.sin((pos_y - 0.02) * 15.5) + 0.022 * smoothstep(-0.14, -0.32, pos_y)
        belly_m = smoothstep(wave_z + 0.008, wave_z - 0.006, pos_z)
        return lerp_rgb(base, c_cream, belly_m)

    raise ValueError(f"Unsupported variant_id: {variant_id}")


def eval_variant_flank_overlay(
    variant_id: str,
    pos_x: np.ndarray,
    pos_y: np.ndarray,
    pos_z: np.ndarray,
    base: np.ndarray,
) -> tuple[np.ndarray, np.ndarray]:
    """Paint crisp flank wave stripes, ocean curls, and teardrop droplet markings."""
    abs_x = np.abs(pos_x)
    flank_lat = smoothstep(0.115, 0.165, abs_x)
    gloss_mask = np.zeros_like(pos_x, dtype=np.float32)

    if variant_id == "PUD-005":
        c_wave = hex_to_srgb_arr("#EDF9F6")
        main_pts = sample_bezier(
            (-0.145, 0.148), (-0.015, 0.215), (0.105, 0.142), (0.280, 0.205),
            0.005, 0.012, 0.013, 0.005, n=48,
        )
        sub_pts = sample_bezier(
            (-0.095, 0.126), (0.015, 0.180), (0.120, 0.118), (0.260, 0.172),
            0.003, 0.006, 0.006, 0.003, n=44,
        )
        m_wave = np.maximum(polyline_ribbon_mask(pos_y, pos_z, main_pts), polyline_ribbon_mask(pos_y, pos_z, sub_pts))
        dots = eval_spot_mask(pos_y, pos_z, abs_x, [(0.055, 0.258, 0.014, 0.013), (0.142, 0.248, 0.018, 0.016), (0.215, 0.256, 0.011, 0.010)])
        mask = np.clip(np.maximum(m_wave, dots) * flank_lat, 0.0, 1.0)
        base = lerp_rgb(base, c_wave, mask * 0.94)
        gloss_mask = mask

    elif variant_id == "PUD-006":
        c_cream = hex_to_srgb_arr("#FFF4E5")
        pts = sample_bezier(
            (0.015, 0.188), (0.090, 0.158), (0.185, 0.238), (0.290, 0.195),
            0.006, 0.013, 0.014, 0.006, n=42,
        )
        m_wave = polyline_ribbon_mask(pos_y, pos_z, pts)
        dots = eval_spot_mask(pos_y, pos_z, abs_x, [(0.075, 0.262, 0.014, 0.012), (0.170, 0.278, 0.016, 0.014), (0.232, 0.145, 0.013, 0.012)])
        mask = np.clip(np.maximum(m_wave, dots) * flank_lat * smoothstep(-0.04, 0.02, pos_y), 0.0, 1.0)
        base = lerp_rgb(base, c_cream, mask * 0.92)
        gloss_mask = mask

    elif variant_id == "PUD-007":
        c_drop = hex_to_srgb_arr("#F8FCFF")
        # Two crisp plump glossy white water-droplet marks per upper flank (bulbous bottom, pointed top)
        drops = np.zeros_like(pos_x, dtype=np.float32)
        for cy, cz, scale in ((0.064, 0.242, 1.18), (0.144, 0.270, 0.84)):
            # Local axis `dy` runs along droplet from top tip (-1) to round bottom (+1)
            dy = (pos_y - cy) * 0.62 - (pos_z - cz) * 0.78
            dz = (pos_y - cy) * 0.78 + (pos_z - cz) * 0.62
            len_h = 0.032 * scale
            u = np.clip((dy + len_h) / (2.0 * len_h), 0.0, 1.0)
            rad_w = 0.0172 * scale * (np.sin(u * np.pi) ** 0.70) * (0.42 + 0.68 * u)
            in_span = (dy >= -len_h) & (dy <= len_h)
            dist = np.abs(dz) / np.maximum(rad_w, 1e-4)
            m = np.where(in_span, np.clip((1.0 - dist) / 0.14 + 0.5, 0.0, 1.0), 0.0)
            drops = np.maximum(drops, m)
        mask = np.clip(drops * flank_lat, 0.0, 1.0)
        base = lerp_rgb(base, c_drop, mask * 0.97)
        gloss_mask = mask

    elif variant_id == "PUD-008":
        c_cream = hex_to_srgb_arr("#F2E8D2")
        # Bold swirling ocean wave band rising smoothly into a clean crest volute on mid-flank (Sheet 08)
        wave_pts = sample_bezier(
            (-0.145, 0.142), (-0.010, 0.195), (0.125, 0.165), (0.285, 0.232),
            0.007, 0.014, 0.015, 0.007, n=48,
        )
        curl_pts = sample_bezier(
            (0.088, 0.178), (0.155, 0.218), (0.148, 0.272), (0.102, 0.252),
            0.011, 0.010, 0.008, 0.005, n=36,
        )
        m_wave = np.maximum(polyline_ribbon_mask(pos_y, pos_z, wave_pts), polyline_ribbon_mask(pos_y, pos_z, curl_pts))
        dots = eval_spot_mask(pos_y, pos_z, abs_x, [(0.005, 0.242, 0.012, 0.011), (0.205, 0.258, 0.013, 0.012)])
        mask = np.clip(np.maximum(m_wave, dots) * flank_lat, 0.0, 1.0)
        base = lerp_rgb(base, c_cream, mask * 0.96)
        gloss_mask = mask

    return base, gloss_mask


def composite_mask_u8(base_img, mask_f: np.ndarray, rgb_u8: tuple[int, int, int], opacity: float = 0.88, blur_px: float = 11.0):
    from PIL import Image, ImageFilter

    m_u8 = np.clip(mask_f * 255.0, 0.0, 255.0).astype(np.uint8)
    m_img = Image.fromarray(m_u8, mode="L")
    if blur_px > 0.0:
        m_img = m_img.filter(ImageFilter.GaussianBlur(radius=blur_px))
    if opacity < 1.0:
        m_img = m_img.point(lambda a: int(round(a * opacity)))
    return Image.composite(Image.new("RGB", base_img.size, rgb_u8), base_img, m_img)


def generate_variant_textures(variant_id: str, npz_path: Path) -> tuple[Path, Path]:
    from PIL import Image

    meta = VARIANT_META[variant_id]
    slug_short = variant_id.lower().replace("-", "")
    tex_dir = ROOT / "assets/creature/materials/textures/puddlim" / f"{slug_short}-q4"
    tex_dir.mkdir(parents=True, exist_ok=True)
    tex_base = tex_dir / f"T_Puddlim_{variant_id}-Q4_BaseColor.png"
    tex_orm = tex_dir / f"T_Puddlim_{variant_id}-Q4_ORM.png"

    data = np.load(npz_path)
    pos_x = data["pos_x"]
    pos_y = data["pos_y"]
    pos_z = data["pos_z"]
    covered = data["covered"]
    res = pos_x.shape[0]

    base = eval_variant_body_srgb(variant_id, pos_x, pos_y, pos_z)
    base, gloss_mask = eval_variant_flank_overlay(variant_id, pos_x, pos_y, pos_z, base)

    # 4-iteration gutter dilation BEFORE Gaussian cheek blush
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

    # Soft flush cheek blushes on front face
    front_side = smoothstep(-0.15, -0.23, pos_y)
    cheek_l = np.hypot((pos_x - 0.146) / 0.036, (pos_z - 0.152) / 0.036)
    cheek_r = np.hypot((pos_x + 0.146) / 0.036, (pos_z - 0.152) / 0.036)
    cheek_mask = np.clip((1.0 - np.minimum(cheek_l, cheek_r)) * 3.5, 0.0, 1.0) * front_side
    up_base = composite_mask_u8(up_base, cheek_mask, rgb_u8=meta["cheek_rgb"], opacity=0.88, blur_px=11.0)
    up_base.save(tex_base, format="PNG")

    # Non-Color ORM (R=AO, G=Roughness, B=Metallic=0)
    ao_f = np.clip(0.88 + 0.12 * smoothstep(0.05, 0.21, pos_z), 0.86, 1.0)
    r_base = meta["roughness_base"]
    rough_f = np.full((res, res), r_base, dtype=np.float32)
    if variant_id == "PUD-007":
        rough_f = rough_f * (1.0 - gloss_mask * 0.58) + cheek_mask * 0.07
        rough_f = np.clip(rough_f, 0.14, 0.72)
    else:
        rough_f = rough_f * (1.0 - gloss_mask * 0.35) + cheek_mask * 0.08
        rough_f = np.clip(rough_f, 0.18, 0.72)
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
    orm_img.save(tex_orm, format="PNG")
    return tex_base, tex_orm


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--npz", required=True)
    ap.add_argument("--variant", required=True)
    args = ap.parse_args()
    tb, to = generate_variant_textures(args.variant, Path(args.npz))
    print(f"[{args.variant}] generated {tb.name} + {to.name}")


if __name__ == "__main__":
    main()
