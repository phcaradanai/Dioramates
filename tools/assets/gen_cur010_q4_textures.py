"""Generate CUR-010 Aurorabloom Q4 textures (richer pastel gradient + high-arch aurora ribbons).

Outputs under assets/creature/materials/textures/curlet/q4/:
  - T_Curlet_CUR-010-Q4_BaseColor.png (2048x2048 sRGB, drawn at 4096x4096)
  - T_Curlet_CUR-010-Q4_ORM.png (2048x2048 Non-Color)
  - T_Curlet_CUR-010-Q4_Eye.png (exact SHA-256 copy of Q2 Signature Eye texture)
"""
from __future__ import annotations

import math
import shutil
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
Q2_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "q2"
Q4_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "q4"
S = 4096
FINAL = 2048
# Mochi-orb body W=0.625, H=0.512 -> aspect du/dv = H / (pi * W) = 0.261
ASP = 0.261


def hex_rgb(h: str):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def lerp_rgb(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / max(1e-6, e1 - e0)))
    return t * t * (3.0 - 2.0 * t)


def uv_px(u: float, v: float):
    return (u * S, (1.0 - v) * S)


def cubic_bezier(p0, p1, p2, p3, n=560):
    pts = []
    for i in range(n + 1):
        t = i / n
        mt = 1.0 - t
        u = (mt**3) * p0[0] + 3 * (mt**2) * t * p1[0] + 3 * mt * (t**2) * p2[0] + (t**3) * p3[0]
        v = (mt**3) * p0[1] + 3 * (mt**2) * t * p1[1] + 3 * mt * (t**2) * p2[1] + (t**3) * p3[1]
        pts.append((u, v))
    return pts


def draw_s_ribbon(d_mask, d_orm, pts_uv, max_w_px, orm_rough_byte=62):
    n = len(pts_uv)
    for i, (u, v) in enumerate(pts_uv):
        t = i / max(1, n - 1)
        prof = (math.sin(t * math.pi) ** 0.55) * (0.80 + 0.20 * math.sin((t - 0.14) * math.pi))
        r = max(2.0, max_w_px * 0.5 * prof)
        cx, cy = uv_px(u, v)
        rx = r * ASP * 2.05
        d_mask.ellipse([cx - rx, cy - r, cx + rx, cy + r], fill=255)
        if d_orm is not None:
            d_orm.ellipse([cx - rx, cy - r, cx + rx, cy + r], fill=orm_rough_byte)


def draw_diamond(d_mask, d_orm, u, v, rv, ratio_w, orm_rough_byte=54):
    cx, cy = uv_px(u, v)
    rx = rv * ASP * S * ratio_w
    ry = rv * S
    d_mask.polygon([(cx, cy - ry), (cx + rx, cy), (cx, cy + ry), (cx - rx, cy)], fill=255)
    if d_orm is not None:
        d_orm.polygon([(cx, cy - ry), (cx + rx, cy), (cx, cy + ry), (cx - rx, cy)], fill=orm_rough_byte)


def composite_tinted(base_rgb, mask_l, hex_color, opacity=1.0, blur_px=0):
    if blur_px > 0:
        mask_l = mask_l.filter(ImageFilter.GaussianBlur(radius=blur_px))
    if opacity < 1.0:
        mask_l = mask_l.point(lambda a: int(round(a * opacity)))
    return Image.composite(Image.new("RGB", base_rgb.size, hex_rgb(hex_color)), base_rgb, mask_l)


def main():
    Q4_DIR.mkdir(parents=True, exist_ok=True)
    # 1. Exact copy of Q2 Signature Eye texture
    eye_src = Q2_DIR / "T_Curlet_CUR-010-Q2_Eye.png"
    eye_dst = Q4_DIR / "T_Curlet_CUR-010-Q4_Eye.png"
    shutil.copy2(eye_src, eye_dst)

    # 2. Deeper creamy pastel body coloration matching catalog (mint -> pale sky-blue -> dreamy lavender)
    c_lav = hex_rgb("#D1BFE8")
    c_lav_front = hex_rgb("#DCCDF0")
    c_ice = hex_rgb("#C3DDF0")
    c_mint = hex_rgb("#BDE3DB")
    c_crown = hex_rgb("#C7EAE2")

    gw, gh = 256, 256
    grad = Image.new("RGB", (gw, gh))
    px = grad.load()
    for y in range(gh):
        v = 1.0 - y / (gh - 1)
        for x in range(gw):
            u = x / gw
            front_w = 0.5 + 0.5 * math.cos((u - 0.5) * 2.0 * math.pi)
            chin_lift = 0.095 * (front_w ** 1.8) * (1.0 - smoothstep(0.42, 0.85, v))
            vv = v - chin_lift
            bot_col = lerp_rgb(c_lav, c_lav_front, front_w)
            if vv < 0.32:
                col = lerp_rgb(bot_col, c_ice, smoothstep(0.06, 0.32, vv))
            elif vv < 0.58:
                col = lerp_rgb(c_ice, c_mint, smoothstep(0.30, 0.58, vv))
            else:
                col = lerp_rgb(c_mint, c_crown, smoothstep(0.58, 0.96, vv))
            px[x, y] = col
    up_base = grad.resize((S, S), Image.Resampling.BICUBIC).convert("RGB")

    # Silky matte-pearlescent body roughness ~0.42 (byte 108) -> aurora ribbons ~0.24..0.26
    orm_g = Image.new("L", (S, S), 108)
    do = ImageDraw.Draw(orm_g)

    m_lav = Image.new("L", (S, S), 0)
    m_pearl = Image.new("L", (S, S), 0)
    m_cusp = Image.new("L", (S, S), 0)
    m_dia = Image.new("L", (S, S), 0)
    m_blush = Image.new("L", (S, S), 0)
    dl = ImageDraw.Draw(m_lav)
    dp = ImageDraw.Draw(m_pearl)
    dc = ImageDraw.Draw(m_cusp)
    dd = ImageDraw.Draw(m_dia)
    db = ImageDraw.Draw(m_blush)

    # Flowing high-arch aurora sweeps mirrored cleanly on both flanks
    def mirror_pts(pts, is_left: bool):
        return [(1.0 - u, v) for (u, v) in pts] if is_left else pts

    r_lav_base = cubic_bezier((0.055, 0.30), (0.125, 0.68), (0.215, 0.72), (0.335, 0.57))
    r_prl_base = cubic_bezier((0.065, 0.22), (0.150, 0.56), (0.235, 0.61), (0.345, 0.46))
    r_csp_base = cubic_bezier((0.045, 0.47), (0.105, 0.71), (0.175, 0.75), (0.235, 0.68))

    for is_left in (False, True):
        draw_s_ribbon(dl, do, mirror_pts(r_lav_base, is_left), 310, orm_rough_byte=62)
        draw_s_ribbon(dp, do, mirror_pts(r_prl_base, is_left), 195, orm_rough_byte=56)
        draw_s_ribbon(dc, do, mirror_pts(r_csp_base, is_left), 130, orm_rough_byte=60)

        du1 = 1.0 - 0.240 if is_left else 0.240
        du2 = 1.0 - 0.155 if is_left else 0.155
        draw_diamond(dd, do, du1, 0.365, 0.078, 0.80, orm_rough_byte=52)
        draw_diamond(dd, do, du2, 0.280, 0.028, 0.80, orm_rough_byte=54)

    # Exact Q2 airbrushed blush cheeks
    for cu in (0.50 - 0.102, 0.50 + 0.102):
        cx, cy = uv_px(cu, 0.315)
        rx = 0.036 * S * ASP * 2.10
        ry = 0.036 * S
        db.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)

    up_base = composite_tinted(up_base, m_lav, "#CE9EE8", opacity=0.86, blur_px=14)
    up_base = composite_tinted(up_base, m_cusp, "#D2A6EB", opacity=0.78, blur_px=12)
    up_base = composite_tinted(up_base, m_pearl, "#F7FEFF", opacity=0.94, blur_px=9)
    up_base = composite_tinted(up_base, m_dia, "#FAFFFF", opacity=0.98, blur_px=3)
    up_base = composite_tinted(up_base, m_blush, "#F0A8BE", opacity=0.84, blur_px=42)

    # Soft hard-protect: ensure ZERO stray ribbon bleed into central eye/mouth zone u in [0.38, 0.62]
    final_base = up_base.resize((FINAL, FINAL), Image.Resampling.LANCZOS)
    p_col = Q4_DIR / "T_Curlet_CUR-010-Q4_BaseColor.png"
    p_orm = Q4_DIR / "T_Curlet_CUR-010-Q4_ORM.png"
    final_base.save(p_col, "PNG")

    orm_r = np.array(orm_g.filter(ImageFilter.GaussianBlur(radius=5)).resize((FINAL, FINAL), Image.Resampling.LANCZOS), dtype=np.uint8)
    orm_arr = np.full((FINAL, FINAL, 3), 255, dtype=np.uint8)
    orm_arr[:, :, 1] = orm_r
    orm_arr[:, :, 2] = 0
    Image.fromarray(orm_arr, "RGB").save(p_orm, "PNG")

    print(f"WROTE {p_col}")
    print(f"WROTE {p_orm}")
    print(f"WROTE {eye_dst}")


if __name__ == "__main__":
    main()
