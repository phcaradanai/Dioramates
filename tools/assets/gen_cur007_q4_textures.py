"""Generate CUR-007 Sporelet Q4 textures on inherited CUR-001 Q4 layout + mushroom cap spots map.

Palette: #EAD8C3 (oatmeal cream body), #C99185 (dusty rose-terracotta mushroom cap),
#FFF1DC (cream stem, chin & cap spots), #A989AF (muted mauve accent / cheeks).
"""
from __future__ import annotations

import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "cur007-q4"
S = 4096
FINAL = 2048
CAP_S = 2048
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


def draw_organic_spot(draw: ImageDraw.ImageDraw, cu: float, cv: float, rx_v: float, ry_v: float, tilt_deg: float = 0.0):
    cx, cy = uv_px(cu, cv)
    rx = rx_v * ASP * S * 1.15
    ry = ry_v * S
    ang = math.radians(tilt_deg)
    ca, sa = math.cos(ang), math.sin(ang)
    pts = []
    for i in range(28):
        t = (i / 28) * 2.0 * math.pi
        lx = math.cos(t) * rx
        ly = math.sin(t) * ry
        pts.append((cx + lx * ca - ly * sa, cy + lx * sa + ly * ca))
    draw.polygon(pts, fill=255)


def generate_cap_texture():
    """Azimuthal-equidistant mushroom cap texture (#C99185 base + distinct #FFF1DC cream spots)."""
    c_rim = hex_rgb("#AE7166")
    c_mid = hex_rgb("#C4877B")
    c_top = hex_rgb("#D4988C")

    gw = 256
    grad = Image.new("RGB", (gw, gw))
    px = grad.load()
    for y in range(gw):
        dy = (y / (gw - 1) - 0.5) / 0.45
        for x in range(gw):
            dx = (x / (gw - 1) - 0.5) / 0.45
            r = min(1.0, math.hypot(dx, dy))
            if r < 0.55:
                col = lerp_rgb(c_top, c_mid, smoothstep(0.0, 0.55, r))
            else:
                col = lerp_rgb(c_mid, c_rim, smoothstep(0.55, 1.0, r))
            px[x, y] = col
    cap = grad.resize((CAP_S, CAP_S), Image.Resampling.BICUBIC).convert("RGB")

    # Sculpted distinct cream-colored spots (#FFF1DC) in azimuthal UV space
    m_spots = Image.new("L", (CAP_S, CAP_S), 0)
    ds = ImageDraw.Draw(m_spots)
    # (u, v, rx, ry, tilt_deg) -- u=0.5,v=0.5 is top center
    cap_spots = [
        (0.50, 0.48, 0.105, 0.088, -10.0),  # Hero crown spot
        (0.26, 0.59, 0.092, 0.074,  24.0),  # Front-left big spot (facing 3/4 view)
        (0.68, 0.63, 0.082, 0.068, -22.0),  # Front-right medium spot
        (0.46, 0.76, 0.066, 0.054,   8.0),  # Front rim spot
        (0.24, 0.35, 0.078, 0.062, -28.0),  # Back-left spot
        (0.73, 0.33, 0.080, 0.066,  28.0),  # Back-right spot
        (0.50, 0.22, 0.068, 0.054,   0.0),  # Back center spot
        (0.15, 0.49, 0.052, 0.044,  10.0),  # Outer left rim accent
        (0.84, 0.51, 0.052, 0.044, -15.0),  # Outer right rim accent
    ]
    for cu, cv, rx, ry, tilt in cap_spots:
        cx, cy = cu * CAP_S, cv * CAP_S
        ang = math.radians(tilt)
        ca, sa = math.cos(ang), math.sin(ang)
        pts = []
        for i in range(32):
            t = (i / 32) * 2.0 * math.pi
            lx = math.cos(t) * rx * CAP_S
            ly = math.sin(t) * ry * CAP_S
            pts.append((cx + lx * ca - ly * sa, cy + lx * sa + ly * ca))
        ds.polygon(pts, fill=255)
    m_spots = m_spots.filter(ImageFilter.GaussianBlur(radius=3)).point(lambda a: int(round(a * 0.96)))
    cap = Image.composite(Image.new("RGB", cap.size, hex_rgb("#FFF1DC")), cap, m_spots)

    p_cap = OUT_DIR / "T_Curlet_CUR-007-Q4_Cap.png"
    cap.resize((1024, 1024), Image.Resampling.LANCZOS).save(p_cap, "PNG")
    print("WROTE", p_cap)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    generate_cap_texture()

    c_bot = hex_rgb("#D8C1AA")
    c_chin = hex_rgb("#FAF0E0")
    c_mid = hex_rgb("#EAD8C3")
    c_top = hex_rgb("#F3E5D4")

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

    # Subtle cream glow (#FFF1DC) on lower-front chin
    m_cream = Image.new("L", (S, S), 0)
    dc = ImageDraw.Draw(m_cream)
    cx, cy = uv_px(0.50, 0.23)
    dc.ellipse([cx - 0.12 * S * ASP * 2.0, cy - 0.12 * S, cx + 0.12 * S * ASP * 2.0, cy + 0.12 * S], fill=255)
    m_cream = m_cream.filter(ImageFilter.GaussianBlur(radius=90)).point(lambda a: int(round(a * 0.36)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#FFF1DC")), up_base, m_cream)

    # Soft rosy cheeks (#E5A29B) at exact inherited Q2 face UV coordinates
    m_blush = Image.new("L", (S, S), 0)
    db = ImageDraw.Draw(m_blush)
    for cu in (0.50 - 0.102, 0.50 + 0.102):
        cx, cy = uv_px(cu, 0.315)
        rx = 0.036 * S * ASP * 2.10
        ry = 0.036 * S
        db.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
    m_blush = m_blush.filter(ImageFilter.GaussianBlur(radius=42)).point(lambda a: int(round(a * 0.74)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#E5A29B")), up_base, m_blush)

    # Organic spore-spot markings (#C2A08D) clustered on upper-mid flanks
    m_flank = Image.new("L", (S, S), 0)
    dfl = ImageDraw.Draw(m_flank)
    flank_spots = [
        (0.244, 0.525, 0.044, 0.034, -14.0),  # Primary soft spot
        (0.302, 0.572, 0.026, 0.021,  10.0),  # Upper rear dot
        (0.202, 0.456, 0.021, 0.017,  -8.0),  # Lower front dot
        (0.286, 0.448, 0.028, 0.022,  16.0),  # Mid-lower spot
        (0.332, 0.504, 0.018, 0.015,   0.0),  # Tiny rear accent
    ]
    for sgn in (-1.0, 1.0):
        for du, v, rx, ry, tilt in flank_spots:
            draw_organic_spot(dfl, 0.50 + sgn * du, v, rx, ry, tilt_deg=sgn * tilt)
    m_flank = m_flank.filter(ImageFilter.GaussianBlur(radius=4)).point(lambda a: int(round(a * 0.92)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#C2A08D")), up_base, m_flank)

    p_col = OUT_DIR / "T_Curlet_CUR-007-Q4_BaseColor.png"
    up_base.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(p_col, "PNG")

    rng = np.random.default_rng(202612147)
    rough = np.clip(150.0 + rng.normal(0.0, 2.2, (FINAL, FINAL)), 142, 158).astype(np.uint8)
    orm = np.zeros((FINAL, FINAL, 3), dtype=np.uint8)
    orm[:, :, 0] = 255
    orm[:, :, 1] = rough
    p_orm = OUT_DIR / "T_Curlet_CUR-007-Q4_ORM.png"
    Image.fromarray(orm, "RGB").save(p_orm, "PNG")
    print("WROTE", p_col)
    print("WROTE", p_orm)


if __name__ == "__main__":
    main()
