"""Generate CUR-004 Cloverkin Q4 textures on inherited CUR-001 Q4 / Aurorabloom UV layout.

Palette: #C4E2CE (primary pastel mint), #68A88C (clover leaves & marking),
#F5E3AD (warm butter-cream chin & feet), #E8A9A7 (rosy airbrushed cheeks).
"""
from __future__ import annotations

import math
import shutil
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
Q2_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "q2"
OUT_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "cur004-q4"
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


def draw_clover_marking(draw: ImageDraw.ImageDraw, cu: float, cv: float, size_v: float, sgn: float):
    """Draw an aspect-corrected four-leaf clover marking + tiny curved stem in UV space."""
    cx, cy = uv_px(cu, cv)
    sx = size_v * ASP * S * 1.15
    sy = size_v * S

    # Four plump heart/rounded lobes at 45, 135, 225, 315 degrees
    for deg in (45.0, 135.0, 225.0, 315.0):
        ang = math.radians(deg)
        ca, sa = math.cos(ang), math.sin(ang)
        pts = []
        steps = 28
        for i in range(steps):
            t = (i / steps) * 2.0 * math.pi
            # Heart lobe pointing outward along +local_x, centered from 0..1
            hx = (13.0 * math.cos(t) - 5.0 * math.cos(2.0 * t) - 2.0 * math.cos(3.0 * t) - math.cos(4.0 * t) + 17.0) / 29.0
            hy = (math.sin(t) ** 3) * 0.72
            lx = hx * 0.95
            ly = hy * 0.72
            rx = lx * ca - ly * sa
            ry = lx * sa + ly * ca
            pts.append((cx + rx * sx, cy - ry * sy))
        draw.polygon(pts, fill=255)

    # Tiny curved stem pointing down-rear
    stem_pts = [
        (cx - sgn * 0.05 * sx, cy + 0.05 * sy),
        (cx - sgn * 0.25 * sx, cy + 0.55 * sy),
        (cx - sgn * 0.55 * sx, cy + 0.92 * sy),
    ]
    draw.line(stem_pts, fill=255, width=max(6, int(0.11 * sy)), joint="curve")


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(Q2_DIR / "T_Curlet_CUR-010-Q2_Eye.png", OUT_DIR / "T_Curlet_CUR-004-Q4_Eye.png")

    c_bot = hex_rgb("#B6D8C2")
    c_chin = hex_rgb("#D8EED9")
    c_mid = hex_rgb("#C4E2CE")
    c_top = hex_rgb("#D4EDDD")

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

    # Subtle warm butter-cream highlight (#F5E3AD) softly airbrushed on lower-front chin
    m_cream = Image.new("L", (S, S), 0)
    dc = ImageDraw.Draw(m_cream)
    cx, cy = uv_px(0.50, 0.22)
    dc.ellipse([cx - 0.12 * S * ASP * 2.0, cy - 0.12 * S, cx + 0.12 * S * ASP * 2.0, cy + 0.12 * S], fill=255)
    m_cream = m_cream.filter(ImageFilter.GaussianBlur(radius=90)).point(lambda a: int(round(a * 0.28)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#F5E3AD")), up_base, m_cream)

    # Seamless airbrushed rosy cheeks (#E8A9A7) at exact inherited Q2 face UV coordinates
    m_blush = Image.new("L", (S, S), 0)
    db = ImageDraw.Draw(m_blush)
    for cu in (0.50 - 0.102, 0.50 + 0.102):
        cx, cy = uv_px(cu, 0.315)
        rx = 0.036 * S * ASP * 2.10
        ry = 0.036 * S
        db.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
    m_blush = m_blush.filter(ImageFilter.GaussianBlur(radius=42)).point(lambda a: int(round(a * 0.80)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#E8A9A7")), up_base, m_blush)

    # Four-leaf clover body marking (#74B292) on both mid flanks
    m_clover = Image.new("L", (S, S), 0)
    dcl = ImageDraw.Draw(m_clover)
    for sgn in (-1.0, 1.0):
        draw_clover_marking(dcl, 0.50 + sgn * 0.242, 0.425, 0.088, sgn)
    m_clover = m_clover.filter(ImageFilter.GaussianBlur(radius=3)).point(lambda a: int(round(a * 0.96)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#74B292")), up_base, m_clover)

    p_col = OUT_DIR / "T_Curlet_CUR-004-Q4_BaseColor.png"
    up_base.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(p_col, "PNG")

    rng = np.random.default_rng(202612144)
    rough = np.clip(150.0 + rng.normal(0.0, 2.2, (FINAL, FINAL)), 142, 158).astype(np.uint8)
    orm = np.zeros((FINAL, FINAL, 3), dtype=np.uint8)
    orm[:, :, 0] = 255
    orm[:, :, 1] = rough
    p_orm = OUT_DIR / "T_Curlet_CUR-004-Q4_ORM.png"
    Image.fromarray(orm, "RGB").save(p_orm, "PNG")
    print("WROTE", p_col)
    print("WROTE", p_orm)


if __name__ == "__main__":
    main()
