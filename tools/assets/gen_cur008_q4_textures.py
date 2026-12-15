"""Generate CUR-008 Amberhorn Q4 textures on inherited CUR-001 Q4 / Aurorabloom UV layout.

Palette: #EBC39A (warm amber-apricot body), #CB916C (autumn leaf & flank markings),
#E9B759 (golden amber horns), #F9E0B2 (warm golden-cream chin highlight).
"""
from __future__ import annotations

import math
import shutil
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
Q2_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "q2"
OUT_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "cur008-q4"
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


def draw_organic_pebble(draw: ImageDraw.ImageDraw, cu: float, cv: float, rx_v: float, ry_v: float, tilt_deg: float = 0.0, kidney: float = 0.0):
    cx, cy = uv_px(cu, cv)
    rx = rx_v * ASP * S * 1.15
    ry = ry_v * S
    ang = math.radians(tilt_deg)
    ca, sa = math.cos(ang), math.sin(ang)
    pts = []
    steps = 32
    for i in range(steps):
        t = (i / steps) * 2.0 * math.pi
        lx = math.cos(t) * rx
        ly = math.sin(t) * ry + kidney * ry * (math.cos(t) ** 2 - 0.5)
        pts.append((cx + lx * ca - ly * sa, cy + lx * sa + ly * ca))
    draw.polygon(pts, fill=255)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(Q2_DIR / "T_Curlet_CUR-010-Q2_Eye.png", OUT_DIR / "T_Curlet_CUR-008-Q4_Eye.png")

    c_bot = hex_rgb("#D8A679")
    c_chin = hex_rgb("#F7DCB0")
    c_mid = hex_rgb("#EBC39A")
    c_top = hex_rgb("#F3D1AA")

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
            bot_col = lerp_rgb(c_bot, c_chin, front_w * 0.72)
            if vv < 0.36:
                col = lerp_rgb(bot_col, c_mid, smoothstep(0.04, 0.36, vv))
            else:
                col = lerp_rgb(c_mid, c_top, smoothstep(0.36, 0.94, vv))
            px[x, y] = col
    up_base = grad.resize((S, S), Image.Resampling.BICUBIC).convert("RGB")

    # Warm golden-cream glow (#F9E0B2) softly airbrushed on lower-front chin
    m_cream = Image.new("L", (S, S), 0)
    dc = ImageDraw.Draw(m_cream)
    cx, cy = uv_px(0.50, 0.23)
    dc.ellipse([cx - 0.12 * S * ASP * 2.0, cy - 0.12 * S, cx + 0.12 * S * ASP * 2.0, cy + 0.12 * S], fill=255)
    m_cream = m_cream.filter(ImageFilter.GaussianBlur(radius=90)).point(lambda a: int(round(a * 0.38)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#F9E0B2")), up_base, m_cream)

    # Seamless airbrushed rosy-coral cheeks (#E48D86) at exact inherited Q2 face UV coordinates
    m_blush = Image.new("L", (S, S), 0)
    db = ImageDraw.Draw(m_blush)
    for cu in (0.50 - 0.102, 0.50 + 0.102):
        cx, cy = uv_px(cu, 0.315)
        rx = 0.036 * S * ASP * 2.10
        ry = 0.036 * S
        db.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
    m_blush = m_blush.filter(ImageFilter.GaussianBlur(radius=42)).point(lambda a: int(round(a * 0.80)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#E48D86")), up_base, m_blush)

    # Organic warm amber pebble markings (#C48458) on upper-mid flanks
    m_marks = Image.new("L", (S, S), 0)
    dm = ImageDraw.Draw(m_marks)
    marks = [
        (0.244, 0.525, 0.062, 0.046, -18.0,  0.22),  # Large organic kidney blotch
        (0.308, 0.582, 0.032, 0.024,  12.0, -0.10),  # Upper rear pebble
        (0.198, 0.445, 0.026, 0.020,  -8.0,  0.00),  # Lower front pebble
        (0.298, 0.452, 0.035, 0.026,  18.0,  0.14),  # Mid-lower pebble
        (0.338, 0.518, 0.022, 0.018,   0.0,  0.00),  # Rear accent spot
    ]
    for sgn in (-1.0, 1.0):
        for du, v, rx, ry, tilt, kid in marks:
            draw_organic_pebble(dm, 0.50 + sgn * du, v, rx, ry, tilt_deg=sgn * tilt, kidney=kid)
    m_marks = m_marks.filter(ImageFilter.GaussianBlur(radius=4)).point(lambda a: int(round(a * 0.94)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#C48458")), up_base, m_marks)

    p_col = OUT_DIR / "T_Curlet_CUR-008-Q4_BaseColor.png"
    up_base.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(p_col, "PNG")

    rng = np.random.default_rng(202612148)
    rough = np.clip(148.0 + rng.normal(0.0, 2.2, (FINAL, FINAL)), 140, 156).astype(np.uint8)
    orm = np.zeros((FINAL, FINAL, 3), dtype=np.uint8)
    orm[:, :, 0] = 255
    orm[:, :, 1] = rough
    p_orm = OUT_DIR / "T_Curlet_CUR-008-Q4_ORM.png"
    Image.fromarray(orm, "RGB").save(p_orm, "PNG")
    print("WROTE", p_col)
    print("WROTE", p_orm)


if __name__ == "__main__":
    main()
