"""Generate CUR-006 Frostbud Q4 textures on inherited CUR-001 Q4 / Aurorabloom UV layout.

Palette: #CCE7EF (primary glacier ice-blue), #A7C3E4 (crystal shadow & lower ice),
#E1D5F5 (rounded lavender tail & feet), #F8FFFF (snowflake markings & frosted chin highlight).
"""
from __future__ import annotations

import math
import shutil
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
Q2_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "q2"
OUT_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "cur006-q4"
S = 4096
FINAL = 2048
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


def draw_aspect_line(draw: ImageDraw.ImageDraw, cu: float, cv: float, x0: float, y0: float, x1: float, y1: float, r_v: float, width_v: float):
    """Draw a crisp line segment with circular endpoints in aspect-corrected UV coordinates."""
    cx, cy = uv_px(cu, cv)
    sx = r_v * ASP * S * 1.15
    sy = r_v * S
    steps = 16
    rad_x = width_v * ASP * S * 1.15
    rad_y = width_v * S
    for k in range(steps + 1):
        t = k / steps
        px = cx + (x0 + (x1 - x0) * t) * sx
        py = cy - (y0 + (y1 - y0) * t) * sy
        draw.ellipse([px - rad_x, py - rad_y, px + rad_x, py + rad_y], fill=255)


def draw_snowflake(draw: ImageDraw.ImageDraw, cu: float, cv: float, radius_v: float):
    """Draw an aspect-corrected six-pointed snowflake with chevron branches."""
    w_arm = radius_v * 0.088
    w_branch = radius_v * 0.072
    for k in range(6):
        ang = math.radians(k * 60.0 + 15.0)
        ca, sa = math.cos(ang), math.sin(ang)
        draw_aspect_line(draw, cu, cv, 0.0, 0.0, ca, sa, radius_v, w_arm)

        # Outer chevron branches at t = 0.58
        for b_sign in (-1.0, 1.0):
            ba = ang + b_sign * math.radians(52.0)
            bx0, by0 = ca * 0.58, sa * 0.58
            bx1 = bx0 + math.cos(ba) * 0.36
            by1 = by0 + math.sin(ba) * 0.36
            draw_aspect_line(draw, cu, cv, bx0, by0, bx1, by1, radius_v, w_branch)

        # Inner small chevron branches at t = 0.32
        for b_sign in (-1.0, 1.0):
            ba = ang + b_sign * math.radians(52.0)
            bx0, by0 = ca * 0.32, sa * 0.32
            bx1 = bx0 + math.cos(ba) * 0.22
            by1 = by0 + math.sin(ba) * 0.22
            draw_aspect_line(draw, cu, cv, bx0, by0, bx1, by1, radius_v, w_branch * 0.85)


def draw_sparkle_dot(draw: ImageDraw.ImageDraw, cu: float, cv: float, rv: float):
    cx, cy = uv_px(cu, cv)
    rx = rv * ASP * S * 1.15
    ry = rv * S
    draw.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(Q2_DIR / "T_Curlet_CUR-010-Q2_Eye.png", OUT_DIR / "T_Curlet_CUR-006-Q4_Eye.png")

    c_bot = hex_rgb("#B4D4EC")
    c_chin = hex_rgb("#E6F6FC")
    c_mid = hex_rgb("#CCE7EF")
    c_top = hex_rgb("#E4F5FA")

    gw, gh = 256, 256
    grad = Image.new("RGB", (gw, gh))
    px = grad.load()
    for y in range(gh):
        v = 1.0 - y / (gh - 1)
        for x in range(gw):
            u = x / gw
            front_w = 0.5 + 0.5 * math.cos((u - 0.5) * 2.0 * math.pi)
            chin_lift = 0.085 * (front_w ** 1.8) * (1.0 - smoothstep(0.38, 0.82, v))
            vv = v - chin_lift
            bot_col = lerp_rgb(c_bot, c_chin, front_w * 0.70)
            if vv < 0.36:
                col = lerp_rgb(bot_col, c_mid, smoothstep(0.04, 0.36, vv))
            else:
                col = lerp_rgb(c_mid, c_top, smoothstep(0.36, 0.94, vv))
            px[x, y] = col
    up_base = grad.resize((S, S), Image.Resampling.BICUBIC).convert("RGB")

    # Subtle frosted-snow highlight (#F8FFFF) airbrushed on lower-front chin
    m_frost = Image.new("L", (S, S), 0)
    df = ImageDraw.Draw(m_frost)
    cx, cy = uv_px(0.50, 0.23)
    df.ellipse([cx - 0.12 * S * ASP * 2.0, cy - 0.12 * S, cx + 0.12 * S * ASP * 2.0, cy + 0.12 * S], fill=255)
    m_frost = m_frost.filter(ImageFilter.GaussianBlur(radius=90)).point(lambda a: int(round(a * 0.34)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#F8FFFF")), up_base, m_frost)

    # Seamless airbrushed rosy cheeks (#E89BAE) at exact inherited Q2 face UV coordinates
    m_blush = Image.new("L", (S, S), 0)
    db = ImageDraw.Draw(m_blush)
    for cu in (0.50 - 0.102, 0.50 + 0.102):
        cx, cy = uv_px(cu, 0.315)
        rx = 0.036 * S * ASP * 2.10
        ry = 0.036 * S
        db.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
    m_blush = m_blush.filter(ImageFilter.GaussianBlur(radius=42)).point(lambda a: int(round(a * 0.80)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#E89BAE")), up_base, m_blush)

    # Crisp frost-white large + small snowflakes (#FFFFFF) on both flanks
    m_snow = Image.new("L", (S, S), 0)
    ds = ImageDraw.Draw(m_snow)
    for sgn in (-1.0, 1.0):
        draw_snowflake(ds, 0.50 + sgn * 0.252, 0.505, 0.104)
        draw_snowflake(ds, 0.50 + sgn * 0.194, 0.365, 0.046)
    m_snow = m_snow.filter(ImageFilter.GaussianBlur(radius=2.5)).point(lambda a: int(round(a * 0.98)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#FFFFFF")), up_base, m_snow)

    p_col = OUT_DIR / "T_Curlet_CUR-006-Q4_BaseColor.png"
    up_base.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(p_col, "PNG")

    rng = np.random.default_rng(202612146)
    rough = np.clip(146.0 + rng.normal(0.0, 2.2, (FINAL, FINAL)), 138, 154).astype(np.uint8)
    orm = np.zeros((FINAL, FINAL, 3), dtype=np.uint8)
    orm[:, :, 0] = 255
    orm[:, :, 1] = rough
    p_orm = OUT_DIR / "T_Curlet_CUR-006-Q4_ORM.png"
    Image.fromarray(orm, "RGB").save(p_orm, "PNG")
    print("WROTE", p_col)
    print("WROTE", p_orm)


if __name__ == "__main__":
    main()
