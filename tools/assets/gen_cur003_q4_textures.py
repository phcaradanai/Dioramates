"""Generate CUR-003 Berrybud Q4 textures on inherited CUR-001 Q4 / Aurorabloom UV layout.

Palette: #E9AFC0 (primary rose-pink), #BD7898 (berries & flank seed markings),
#86B69A (crown leaves), #F9DDD8 (soft cream-pink chin highlight).
"""
from __future__ import annotations

import math
import shutil
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
Q2_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "q2"
OUT_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "cur003-q4"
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


def draw_teardrop_seed(draw: ImageDraw.ImageDraw, cu: float, cv: float, rv: float, tilt_deg: float = 0.0):
    """Draw an aspect-corrected plump teardrop berry-seed marking in UV space."""
    cx, cy = uv_px(cu, cv)
    rx = rv * ASP * S * 1.15
    ry = rv * S * 1.48
    ang = math.radians(tilt_deg)
    ca, sa = math.cos(ang), math.sin(ang)

    pts = []
    steps = 28
    for i in range(steps):
        t = (i / steps) * 2.0 * math.pi
        # Plump teardrop: narrower at top (sin(t) < 0 in image Y), fuller at bottom
        ny = math.sin(t)
        taper = 1.0 - 0.34 * max(0.0, -ny) + 0.12 * max(0.0, ny)
        lx = math.cos(t) * rx * taper
        ly = ny * ry
        px = cx + lx * ca - ly * sa
        py = cy + lx * sa + ly * ca
        pts.append((px, py))
    draw.polygon(pts, fill=255)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(Q2_DIR / "T_Curlet_CUR-010-Q2_Eye.png", OUT_DIR / "T_Curlet_CUR-003-Q4_Eye.png")

    c_bot = hex_rgb("#D896AC")
    c_chin = hex_rgb("#F7D4DD")
    c_mid = hex_rgb("#E9AFC0")
    c_top = hex_rgb("#F2C4D2")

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
            bot_col = lerp_rgb(c_bot, c_chin, front_w * 0.65)
            if vv < 0.36:
                col = lerp_rgb(bot_col, c_mid, smoothstep(0.04, 0.36, vv))
            else:
                col = lerp_rgb(c_mid, c_top, smoothstep(0.36, 0.94, vv))
            px[x, y] = col
    up_base = grad.resize((S, S), Image.Resampling.BICUBIC).convert("RGB")

    # Subtle cream-pink highlight (#F9DDD8) softly airbrushed on lower-front chin
    m_cream = Image.new("L", (S, S), 0)
    dc = ImageDraw.Draw(m_cream)
    cx, cy = uv_px(0.50, 0.24)
    dc.ellipse([cx - 0.12 * S * ASP * 2.0, cy - 0.12 * S, cx + 0.12 * S * ASP * 2.0, cy + 0.12 * S], fill=255)
    m_cream = m_cream.filter(ImageFilter.GaussianBlur(radius=90)).point(lambda a: int(round(a * 0.34)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#F9DDD8")), up_base, m_cream)

    # Seamless airbrushed rosy cheeks (#E4859A) at exact inherited Q2 face UV coordinates
    m_blush = Image.new("L", (S, S), 0)
    db = ImageDraw.Draw(m_blush)
    for cu in (0.50 - 0.102, 0.50 + 0.102):
        cx, cy = uv_px(cu, 0.315)
        rx = 0.036 * S * ASP * 2.10
        ry = 0.036 * S
        db.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
    m_blush = m_blush.filter(ImageFilter.GaussianBlur(radius=42)).point(lambda a: int(round(a * 0.82)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#E4859A")), up_base, m_blush)

    # Five plump teardrop berry-seed markings (#BD7898) on each upper-mid flank
    m_seeds = Image.new("L", (S, S), 0)
    ds = ImageDraw.Draw(m_seeds)
    # (du from u=0.50, v, radius_v, tilt_deg)
    seeds = [
        (0.240, 0.585, 0.0235, -10.0),
        (0.282, 0.525, 0.0255,   6.0),
        (0.210, 0.495, 0.0225,  -5.0),
        (0.262, 0.440, 0.0215,   8.0),
        (0.318, 0.570, 0.0205,  12.0),
    ]
    for sgn in (-1.0, 1.0):
        for du, v, rv, tilt in seeds:
            draw_teardrop_seed(ds, 0.50 + sgn * du, v, rv, tilt_deg=sgn * tilt)
    m_seeds = m_seeds.filter(ImageFilter.GaussianBlur(radius=3)).point(lambda a: int(round(a * 0.96)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#B66C8E")), up_base, m_seeds)

    p_col = OUT_DIR / "T_Curlet_CUR-003-Q4_BaseColor.png"
    up_base.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(p_col, "PNG")

    rng = np.random.default_rng(202612143)
    rough = np.clip(148.0 + rng.normal(0.0, 2.2, (FINAL, FINAL)), 140, 156).astype(np.uint8)
    orm = np.zeros((FINAL, FINAL, 3), dtype=np.uint8)
    orm[:, :, 0] = 255
    orm[:, :, 1] = rough
    p_orm = OUT_DIR / "T_Curlet_CUR-003-Q4_ORM.png"
    Image.fromarray(orm, "RGB").save(p_orm, "PNG")
    print("WROTE", p_col)
    print("WROTE", p_orm)


if __name__ == "__main__":
    main()
