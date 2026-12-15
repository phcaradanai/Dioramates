"""Generate CUR-009 Moonpetal Q4 textures on inherited CUR-001 Q4 / Aurorabloom UV layout.

Authoritative palette:
  #D4C9EA -- Primary soft pastel lavender body
  #9EABD8 -- Periwinkle-lavender accent (petal ear base & subtle cool underside depth)
  #F1E8CE -- Warm moonlit ivory (crescent moon + rounded twin star markings)
  #EAE4F7 -- Luminous pale pearl-lavender (front chest/chin face highlight)
"""
from __future__ import annotations

import math
import shutil
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
Q2_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "q2"
OUT_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "cur009-q4"
S = 4096
FINAL = 2048
ASP = 0.261


def hex_rgb(h: str):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def lerp_rgb(a, b, t: float):
    t = max(0.0, min(1.0, t))
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def smoothstep(e0: float, e1: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - e0) / max(1e-6, e1 - e0)))
    return t * t * (3.0 - 2.0 * t)


def uv_px(u: float, v: float):
    return (u * S, (1.0 - v) * S)


def draw_soft_star(draw: ImageDraw.ImageDraw, cu: float, cv: float, r_v: float, rot_deg: float, local_aspect: float):
    """Draw a classic plump rounded-tip 5-pointed pastel star compensated for local UV metric aspect (dv/du)."""
    cx, cy = uv_px(cu, cv)
    sx = r_v * local_aspect * S
    sy = r_v * S
    rot = math.radians(rot_deg)
    # Build 10 alternating outer/inner vertices, then round corners cleanly with Chaikin smoothing
    verts = []
    for k in range(10):
        ang = math.radians(k * 36.0) + rot
        rad = 1.0 if (k % 2 == 0) else 0.47
        verts.append((rad * math.sin(ang), rad * math.cos(ang)))
    # 2 passes of Chaikin corner-cutting rounds tips & inner valleys into plump toy stars
    pts_norm = verts
    for _ in range(3):
        nxt = []
        n = len(pts_norm)
        for i in range(n):
            p0 = pts_norm[i]
            p1 = pts_norm[(i + 1) % n]
            nxt.append((0.75 * p0[0] + 0.25 * p1[0], 0.75 * p0[1] + 0.25 * p1[1]))
            nxt.append((0.25 * p0[0] + 0.75 * p1[0], 0.25 * p0[1] + 0.75 * p1[1]))
        pts_norm = nxt
    pts = [(cx + px * sx, cy - py * sy) for px, py in pts_norm]
    draw.polygon(pts, fill=255)


def make_petal_ear_texture():
    """Smooth continuous periwinkle-lavender to blossom-pink petal ear gradient (1024x1024 sRGB)."""
    w, h = 1024, 1024
    stops = [
        (0.00, hex_rgb("#9EABD8")),  # Deep periwinkle-lavender root (matches palette #9EABD8)
        (0.18, hex_rgb("#B2AEE2")),  # Soft periwinkle-lilac upper transition
        (0.38, hex_rgb("#CFAEE6")),  # Soft lavender-orchid upper-mid blade
        (0.58, hex_rgb("#EBBCE2")),  # Silky lilac-rose mid blend
        (0.78, hex_rgb("#F6C6DF")),  # Blossom pastel pink lower blade
        (1.00, hex_rgb("#FBD7E9")),  # Soft dreamy pink flared petal tip
    ]
    arr = np.zeros((h, w, 3), dtype=np.uint8)
    for y in range(h):
        v = 1.0 - y / (h - 1)  # v=0 root -> v=1 tip
        c = stops[-1][1]
        for k in range(len(stops) - 1):
            t0, c0 = stops[k]
            t1, c1 = stops[k + 1]
            if v <= t1:
                u = smoothstep(t0, t1, v)
                c = lerp_rgb(c0, c1, u)
                break
        arr[y, :, :] = c
    p = OUT_DIR / "T_Curlet_CUR-009-Q4_PetalEar.png"
    Image.fromarray(arr, "RGB").save(p, "PNG")
    print("WROTE", p)


def make_moon_texture():
    """Rich warm moonlit-ivory moon texture (#F1E8CE) with creamy depth against light backdrops (1024x1024 sRGB)."""
    w, h = 1024, 1024
    c_tip = hex_rgb("#E0CFA2")
    c_core = hex_rgb("#F1E8CE")
    c_warm = hex_rgb("#E8D9B0")
    arr = np.zeros((h, w, 3), dtype=np.uint8)
    for y in range(h):
        v = 1.0 - y / (h - 1)
        belly = math.sin(math.pi * v) ** 0.72
        c = lerp_rgb(c_tip, c_core, 0.30 + 0.70 * belly)
        c = lerp_rgb(c, c_warm, 0.30 * (1.0 - belly))
        arr[y, :, :] = c
    p = OUT_DIR / "T_Curlet_CUR-009-Q4_Moon.png"
    Image.fromarray(arr, "RGB").save(p, "PNG")
    print("WROTE", p)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(Q2_DIR / "T_Curlet_CUR-010-Q2_Eye.png", OUT_DIR / "T_Curlet_CUR-009-Q4_Eye.png")

    # Warm soft pastel lilac-lavender (#D4C9EA) matching reference body (keep #9EABD8 subtle at very bottom shadow only)
    c_bot = lerp_rgb(hex_rgb("#C3B4DF"), hex_rgb("#9EABD8"), 0.22)
    c_chin = hex_rgb("#EAE4F7")
    c_mid = hex_rgb("#D4C9EA")
    c_top = hex_rgb("#DCD0F0")

    gw, gh = 256, 256
    grad = Image.new("RGB", (gw, gh))
    px = grad.load()
    for y in range(gh):
        v = 1.0 - y / (gh - 1)
        for x in range(gw):
            u = x / gw
            front_w = 0.5 + 0.5 * math.cos((u - 0.5) * 2.0 * math.pi)
            chin_lift = 0.11 * (front_w ** 1.6) * (1.0 - smoothstep(0.40, 0.85, v))
            vv = v - chin_lift
            bot_col = lerp_rgb(c_bot, c_chin, front_w * 0.75)
            if vv < 0.36:
                col = lerp_rgb(bot_col, c_mid, smoothstep(0.04, 0.36, vv))
            else:
                col = lerp_rgb(c_mid, lerp_rgb(c_top, c_chin, 0.30 * front_w), smoothstep(0.36, 0.94, vv))
            px[x, y] = col
    up_base = grad.resize((S, S), Image.Resampling.BICUBIC).convert("RGB")

    # Luminous pale pearl-lavender glow (#EAE4F7) softly airbrushed on front chest/chin
    m_pearl = Image.new("L", (S, S), 0)
    dp = ImageDraw.Draw(m_pearl)
    cx, cy = uv_px(0.50, 0.32)
    dp.ellipse([cx - 0.16 * S * 0.28, cy - 0.16 * S, cx + 0.16 * S * 0.28, cy + 0.16 * S], fill=255)
    m_pearl = m_pearl.filter(ImageFilter.GaussianBlur(radius=110)).point(lambda a: int(round(a * 0.44)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#EAE4F7")), up_base, m_pearl)

    # Rosy pastel cheeks (#F09EB8) at inherited Q2 face UV coordinates
    m_blush = Image.new("L", (S, S), 0)
    db = ImageDraw.Draw(m_blush)
    for cu in (0.50 - 0.102, 0.50 + 0.102):
        cx, cy = uv_px(cu, 0.315)
        rx = 0.036 * S * ASP * 2.10
        ry = 0.036 * S
        db.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
    m_blush = m_blush.filter(ImageFilter.GaussianBlur(radius=42)).point(lambda a: int(round(a * 0.80)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#F09EB8")), up_base, m_blush)

    # Soft rounded 5-pointed moonlit-ivory star markings (#F1E8CE)
    # Placed clearly in the open upper-mid flank between the right eye and higher petal ear
    m_stars = Image.new("L", (S, S), 0)
    ds = ImageDraw.Draw(m_stars)
    # Large upper-flank star (-X) + Small lower-rear star (-X)
    draw_soft_star(ds, cu=0.356, cv=0.512, r_v=0.092, rot_deg=10.0, local_aspect=0.280)
    draw_soft_star(ds, cu=0.268, cv=0.394, r_v=0.054, rot_deg=-15.0, local_aspect=0.248)
    # Opposite rear-flank pair (+X, tucked beyond u=0.77 so clean in -52 deg 3/4 view)
    draw_soft_star(ds, cu=0.772, cv=0.512, r_v=0.084, rot_deg=-10.0, local_aspect=0.265)
    draw_soft_star(ds, cu=0.838, cv=0.394, r_v=0.048, rot_deg=15.0, local_aspect=0.246)
    m_stars = m_stars.filter(ImageFilter.GaussianBlur(radius=2.2)).point(lambda a: int(round(a * 0.99)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#F5E9C2")), up_base, m_stars)

    p_col = OUT_DIR / "T_Curlet_CUR-009-Q4_BaseColor.png"
    up_base.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(p_col, "PNG")
    print("WROTE", p_col)

    rng = np.random.default_rng(202612149)
    rough = np.clip(148.0 + rng.normal(0.0, 2.2, (FINAL, FINAL)), 140, 156).astype(np.uint8)
    orm = np.zeros((FINAL, FINAL, 3), dtype=np.uint8)
    orm[:, :, 0] = 255
    orm[:, :, 1] = rough
    p_orm = OUT_DIR / "T_Curlet_CUR-009-Q4_ORM.png"
    Image.fromarray(orm, "RGB").save(p_orm, "PNG")
    print("WROTE", p_orm)

    make_petal_ear_texture()
    make_moon_texture()


if __name__ == "__main__":
    main()
