"""Generate supersampled R2 textures for CUR-002 Beanlet & CUR-003 Berrybud.

Preserves exact UV placement of existing CUR-002/CUR-003 freckles & berry seeds while
fixing aspect ratio distortion, adding rich catalog-matched vertical gradients, and
copying the Signature Eye texture untouched.
"""
from __future__ import annotations

import math
import shutil
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
Q2_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "q2"
OUT_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "r2"
S = 4096
FINAL = 2048
# Standard Curlet cylindrical body UV stretch du/dv ~= 0.30
ASP = 0.30


def hex_rgb(h: str):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def lerp_rgb(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / max(1e-6, e1 - e0)))
    return t * t * (3.0 - 2.0 * t)


def make_vertical_gradient(bot_hex: str, mid_hex: str, top_hex: str) -> Image.Image:
    c_bot, c_mid, c_top = hex_rgb(bot_hex), hex_rgb(mid_hex), hex_rgb(top_hex)
    gw, gh = 64, 256
    g = Image.new("RGB", (gw, gh))
    px = g.load()
    for y in range(gh):
        v = 1.0 - y / (gh - 1)
        if v < 0.45:
            col = lerp_rgb(c_bot, c_mid, smoothstep(0.05, 0.45, v))
        else:
            col = lerp_rgb(c_mid, c_top, smoothstep(0.45, 0.94, v))
        for x in range(gw):
            px[x, y] = col
    return g.resize((S, S), Image.Resampling.BICUBIC).convert("RGB")


def composite_tinted(base_rgb: Image.Image, mask_l: Image.Image, hex_color: str, opacity=1.0, blur_px=0):
    if blur_px > 0:
        mask_l = mask_l.filter(ImageFilter.GaussianBlur(radius=blur_px))
    if opacity < 1.0:
        mask_l = mask_l.point(lambda a: int(round(a * opacity)))
    return Image.composite(Image.new("RGB", base_rgb.size, hex_rgb(hex_color)), base_rgb, mask_l)


def gen_cur002():
    # Soft pistachio-sage gradient matching catalog (#CEE2B1 crown -> #C7DDA8 mid -> #AFC78F lower)
    base = make_vertical_gradient("#AFC78F", "#C7DDA8", "#CEE2B1")
    m = Image.new("L", (S, S), 0)
    d = ImageDraw.Draw(m)
    # Exact freckles UV cluster positions sampled from T_Curlet_CUR-002_BaseColor.png (mirrored left & right)
    # Circular in 3D -> narrow horizontally in UV by ASP
    dots = [
        (0.332, 0.398, 0.011),
        (0.358, 0.395, 0.012),
        (0.345, 0.372, 0.015),
        (0.328, 0.354, 0.010),
        (0.354, 0.350, 0.011),
        (0.370, 0.374, 0.008),
    ]
    for is_left in (False, True):
        for u, v, rv in dots:
            uu = 1.0 - u if is_left else u
            cx, cy = uu * S, (1.0 - v) * S
            rx = rv * ASP * S * 1.15
            ry = rv * S
            d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
    base = composite_tinted(base, m, "#7CA870", opacity=0.92, blur_px=3)
    out = OUT_DIR / "T_Curlet_CUR-002-R2_BaseColor.png"
    base.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(out, "PNG")
    print("WROTE", out)


def draw_teardrop(d: ImageDraw.ImageDraw, u: float, v: float, rv: float, tilt_deg: float):
    cx, cy = u * S, (1.0 - v) * S
    rx = rv * ASP * S * 1.72
    ry = rv * S * 1.15
    ang = math.radians(tilt_deg)
    ca, sa = math.cos(ang), math.sin(ang)
    pts = []
    n = 36
    for i in range(n):
        t = (i / n) * 2.0 * math.pi
        # Plump rounded teardrop: narrower at top (+y), fuller at bottom (-y)
        px = math.cos(t) * (0.72 + 0.32 * max(0.0, -math.sin(t))) * rx
        py = math.sin(t) * ry
        # Rotate slightly in UV-corrected screen space
        rxp = px * ca - py * sa * ASP
        ryp = (px / max(1e-4, ASP)) * sa + py * ca
        pts.append((cx + rxp, cy - ryp))
    d.polygon(pts, fill=255)


def gen_cur003():
    # Creamy strawberry-pink gradient matching catalog (#F4C4D3 crown -> #E9AFC0 mid -> #DE9CB1 lower)
    base = make_vertical_gradient("#DE9CB1", "#E9AFC0", "#F4C4D3")
    m = Image.new("L", (S, S), 0)
    d = ImageDraw.Draw(m)
    # 5 wider, clearly readable strawberry-seed teardrops matching catalog upper-back flank fan
    seeds = [
        (0.188, 0.625, 0.025, 8.0),
        (0.240, 0.642, 0.028, 4.0),
        (0.282, 0.548, 0.026, -2.0),
        (0.200, 0.506, 0.026, 6.0),
        (0.262, 0.432, 0.025, 0.0),
    ]
    for is_left in (False, True):
        for u, v, rv, tilt in seeds:
            uu = 1.0 - u if is_left else u
            tt = -tilt if is_left else tilt
            draw_teardrop(d, uu, v, rv, tt)
    base = composite_tinted(base, m, "#C47896", opacity=0.90, blur_px=4)
    out = OUT_DIR / "T_Curlet_CUR-003-R2_BaseColor.png"
    base.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(out, "PNG")
    print("WROTE", out)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    eye_src = Q2_DIR / "T_Curlet_CUR-010-Q2_Eye.png"
    eye_dst = OUT_DIR / "T_Curlet_Signature_Eye.png"
    shutil.copy2(eye_src, eye_dst)
    print("WROTE", eye_dst)
    gen_cur002()
    gen_cur003()


if __name__ == "__main__":
    main()
