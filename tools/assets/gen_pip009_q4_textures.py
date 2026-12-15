"""Generate PIP-009 Celestip Q4 refined UV textures using Curlet Q4's Pillow
Gaussian-blur + Image.composite soft blush & mask technique.

Reads the 2048x2048 UV->3D position lookup exported by `refine_pip009_celestip_q4.py`
and writes:
  - assets/creature/materials/textures/pipkin/pip009-q4/T_Pipkin_PIP-009-Q4_BaseColor.png (2048x2048 sRGB)
  - assets/creature/materials/textures/pipkin/pip009-q4/T_Pipkin_PIP-009-Q4_ORM.png (1024x1024 Non-Color)
"""

from __future__ import annotations

import argparse
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
TEX_DIR = ROOT / "assets/creature/materials/textures/pipkin/pip009-q4"
TEX_BASE = TEX_DIR / "T_Pipkin_PIP-009-Q4_BaseColor.png"
TEX_ORM = TEX_DIR / "T_Pipkin_PIP-009-Q4_ORM.png"


def hex_to_srgb_u8(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def lerp_rgb(a: np.ndarray, b: np.ndarray, t: np.ndarray) -> np.ndarray:
    t_c = np.clip(t, 0.0, 1.0)[..., None]
    return a * (1.0 - t_c) + b * t_c


def composite_mask_u8(base_img: Image.Image, mask_f: np.ndarray, rgb_u8: tuple[int, int, int], opacity: float = 1.0, blur_px: float = 0.0) -> Image.Image:
    m_u8 = np.clip(mask_f * 255.0, 0.0, 255.0).astype(np.uint8)
    m_img = Image.fromarray(m_u8, mode="L")
    if blur_px > 0.0:
        m_img = m_img.filter(ImageFilter.GaussianBlur(radius=blur_px))
    if opacity < 1.0:
        m_img = m_img.point(lambda a: int(round(a * opacity)))
    return Image.composite(Image.new("RGB", base_img.size, rgb_u8), base_img, m_img)


def star5_mask(du: np.ndarray, dv: np.ndarray, r_outer: float, r_inner: float, rot_deg: float) -> np.ndarray:
    ang = np.arctan2(dv, du) - math.radians(rot_deg - 90.0)
    r = np.hypot(du, dv)
    sector = (ang % (2.0 * math.pi / 5.0)) / (2.0 * math.pi / 5.0)
    tri = 1.0 - np.abs(2.0 * sector - 1.0)
    r_bound = r_inner + (r_outer - r_inner) * (tri ** 1.15)
    aa = max(r_outer * 0.045, 0.0012)
    return np.clip((r_bound - r) / aa + 0.5, 0.0, 1.0)


def flower5_masks(dx: np.ndarray, dz: np.ndarray, petal_dist: float, petal_rx: float, petal_ry: float) -> tuple[np.ndarray, np.ndarray]:
    """Return (outer_petal_mask, inner_petal_depth_mask) for a delicate 5-petal sakura flower."""
    outer = np.zeros_like(dx, dtype=np.float32)
    inner = np.zeros_like(dx, dtype=np.float32)
    for i in range(5):
        ang = math.radians(i * 72.0 - 90.0)
        cx = petal_dist * math.cos(ang)
        cz = petal_dist * math.sin(ang)
        ux = dx - cx
        uz = dz - cz
        ca, sa = math.cos(ang), math.sin(ang)
        along = ux * ca + uz * sa
        across = -ux * sa + uz * ca
        taper = 0.72 + 0.30 * np.clip(along / max(petal_ry, 1e-5), -1.0, 1.0)
        d = np.hypot(across / (petal_rx * taper), along / petal_ry)
        outer = np.maximum(outer, np.clip((1.0 - d) / 0.09 + 0.5, 0.0, 1.0))

        # Subtle deeper lavender inner-petal throat near flower center
        d_in = np.hypot(across / (petal_rx * 0.55), (along + petal_ry * 0.25) / (petal_ry * 0.65))
        inner = np.maximum(inner, np.clip((1.0 - d_in) / 0.16 + 0.5, 0.0, 1.0))
    return outer, inner * outer


def generate(npz_path: Path) -> None:
    TEX_DIR.mkdir(parents=True, exist_ok=True)
    data = np.load(npz_path)
    pos_x = data["pos_x"]
    pos_y = data["pos_y"]
    pos_z = data["pos_z"]
    covered = data["covered"]
    res = pos_x.shape[0]

    # Authoritative Celestip pastel aurora palette
    c_ice = np.array(hex_to_srgb_u8("#E4EAF5"), dtype=np.float32)
    c_mint = np.array(hex_to_srgb_u8("#B9DFD5"), dtype=np.float32)
    c_lav = np.array(hex_to_srgb_u8("#DCC6F0"), dtype=np.float32)
    c_lav_deep = np.array(hex_to_srgb_u8("#D2B6EC"), dtype=np.float32)
    c_star = np.array(hex_to_srgb_u8("#F5DDA5"), dtype=np.float32)
    c_star_sm = np.array([251.0, 239.0, 192.0], dtype=np.float32)
    c_sparkle = np.array([254.0, 252.0, 245.0], dtype=np.float32)

    base = np.broadcast_to(c_ice, (res, res, 3)).copy()

    # Mint-aqua sweep across upper-left crown & shoulder (adapted for mochi height [0.028..0.528])
    mint_field = np.exp(-((pos_x + 0.17) ** 2 / (2 * 0.20**2) + (pos_z - 0.34) ** 2 / (2 * 0.18**2)))
    mint_back = np.exp(-((pos_y - 0.13) ** 2 / (2 * 0.23**2) + (pos_z - 0.37) ** 2 / (2 * 0.16**2)))
    mint_w = np.clip(0.85 * mint_field + 0.45 * mint_back, 0.0, 0.88)
    base = lerp_rgb(base, c_mint, mint_w)

    # Pastel orchid-lavender sweep across lower-left / rear hip & lower back
    lav_hip = np.exp(-((pos_x + 0.15) ** 2 / (2 * 0.22**2) + (pos_y - 0.08) ** 2 / (2 * 0.23**2) + (pos_z - 0.13) ** 2 / (2 * 0.14**2)))
    lav_right_low = np.exp(-((pos_x - 0.18) ** 2 / (2 * 0.20**2) + (pos_z - 0.11) ** 2 / (2 * 0.13**2)))
    lav_w = np.clip(0.95 * lav_hip + 0.45 * lav_right_low, 0.0, 0.92)
    base = lerp_rgb(base, c_lav, lav_w)

    tail_glow = np.exp(-((pos_x) ** 2 / (2 * 0.15**2) + (pos_y - 0.24) ** 2 / (2 * 0.13**2) + (pos_z - 0.14) ** 2 / (2 * 0.12**2)))
    base = lerp_rgb(base, c_lav_deep, np.clip(tail_glow * 0.72, 0.0, 0.72))

    # Left flank Golden Stars & Sparkles
    left_flank = pos_x < -0.13
    phi = np.arctan2(pos_y, -pos_x)

    def apply_flank_star(phi_c: float, z_c: float, r_m: float, rot_deg: float, color: np.ndarray, side_mask: np.ndarray, phi_arr: np.ndarray) -> None:
        nonlocal base
        du = (phi_arr - phi_c) * 0.295
        dv = pos_z - z_c
        sv_val = star5_mask(du, dv, r_outer=r_m, r_inner=r_m * 0.52, rot_deg=rot_deg) * side_mask
        base = lerp_rgb(base, color, sv_val * 0.96)

    apply_flank_star(phi_c=-0.22, z_c=0.195, r_m=0.042, rot_deg=-8.0, color=c_star, side_mask=left_flank, phi_arr=phi)
    apply_flank_star(phi_c=-0.40, z_c=0.142, r_m=0.022, rot_deg=12.0, color=c_star_sm, side_mask=left_flank, phi_arr=phi)

    right_flank = pos_x > 0.13
    phi_r = np.arctan2(pos_y, pos_x)
    apply_flank_star(phi_c=0.05, z_c=0.190, r_m=0.032, rot_deg=10.0, color=c_star_sm, side_mask=right_flank, phi_arr=phi_r)

    for sp_phi, sp_z, sp_r in [(-0.02, 0.255, 0.0085), (0.14, 0.222, 0.007), (-0.18, 0.120, 0.0065)]:
        du = (phi - sp_phi) * 0.295
        dv = pos_z - sp_z
        d2 = (du / sp_r) ** 2 + (dv / sp_r) ** 2
        sa = np.clip((1.0 - d2) * 3.0, 0.0, 1.0) * left_flank * 0.90
        base = lerp_rgb(base, c_sparkle, sa)

    # Edge-dilate uncovered UV gutter pixels (3 iterations max) BEFORE Pillow soft masks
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

    up_base = Image.fromarray(img_u8, mode="RGB")

    # 1. Soft feathered Cream Belly Patch (radius=14 px GaussianBlur on 2048x2048)
    front_mask = np.clip((-pos_y - 0.13) / 0.08, 0.0, 1.0)
    belly_d2 = (pos_x / 0.145) ** 2 + ((pos_z - 0.118) / 0.122) ** 2
    belly_hard = np.clip((1.0 - belly_d2) * 6.0, 0.0, 1.0) * front_mask
    up_base = composite_mask_u8(up_base, belly_hard, (251, 248, 246), opacity=0.96, blur_px=14.0)

    # 2. Curlet Q4 ACTUAL Soft Airbrushed Blush Technique (Pillow GaussianBlur r=26 @ 2048px, opacity=0.82)
    blush_mask = np.zeros((res, res), dtype=np.float32)
    cmask = np.clip((-pos_y - 0.15) / 0.06, 0.0, 1.0)
    for sx in (-1.0, 1.0):
        cd2 = ((pos_x - sx * 0.168) / 0.044) ** 2 + ((pos_z - 0.205) / 0.026) ** 2
        blush_mask = np.maximum(blush_mask, (cd2 <= 1.0).astype(np.float32) * cmask)
    up_base = composite_mask_u8(up_base, blush_mask, hex_to_srgb_u8("#F4A6BA"), opacity=0.82, blur_px=26.0)

    # 3. Refined 5-Petal Lavender Belly Flower (centered at x=0, z=0.130)
    f_outer, f_inner = flower5_masks(pos_x, pos_z - 0.130, petal_dist=0.025, petal_rx=0.0145, petal_ry=0.0225)
    f_front = (pos_y < -0.18).astype(np.float32)
    up_base = composite_mask_u8(up_base, f_outer * f_front, hex_to_srgb_u8("#C8ACE6"), opacity=0.94, blur_px=1.5)
    up_base = composite_mask_u8(up_base, f_inner * f_front, hex_to_srgb_u8("#B492DA"), opacity=0.55, blur_px=2.0)

    fctr_d2 = (pos_x / 0.010) ** 2 + ((pos_z - 0.130) / 0.010) ** 2
    fctr_m = np.clip((1.0 - fctr_d2) * 4.5, 0.0, 1.0) * f_front
    up_base = composite_mask_u8(up_base, fctr_m, (250, 247, 250), opacity=0.98, blur_px=1.0)

    up_base.save(TEX_BASE, "PNG", optimize=True)

    # 1024x1024 Non-Color ORM (R=AO 250, G=Roughness 0.68..0.72, B=0)
    orm_res = 1024
    rng = np.random.default_rng(42)
    noise = rng.normal(0.0, 0.012, size=(orm_res, orm_res)).astype(np.float32)
    rough = np.clip((0.70 + noise) * 255.0, 0, 255).astype(np.uint8)
    ao = np.full((orm_res, orm_res), 250, dtype=np.uint8)
    met = np.zeros((orm_res, orm_res), dtype=np.uint8)
    orm = np.stack([ao, rough, met], axis=-1)
    Image.fromarray(orm, mode="RGB").save(TEX_ORM, "PNG", optimize=True)
    print(f"WROTE {TEX_BASE} and {TEX_ORM}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--npz", required=True)
    args = parser.parse_args()
    generate(Path(args.npz))
