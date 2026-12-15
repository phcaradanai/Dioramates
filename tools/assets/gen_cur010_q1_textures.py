"""Generate supersampled 2048x2048 sRGB BaseColor + Non-Color ORM textures for CUR-010 Aurorabloom Q1.

Drawn at 4096x4096 and Lanczos-downsampled to 2048x2048 for razor-crisp organic curves.
ZERO baked studio lighting — pure reference-matched pearlescent albedo & roughness differentiation.

Curlet spherical UV convention (Blender Z-up, front -Y):
  u = atan2(x, -y) / (2*pi) + 0.5   (u=0.50 front -Y, u=0.25 right flank -X, u=0.75 left flank +X)
  v = (z - zmin) / (zmax - zmin)    (0 bottom, 1 crown; Pillow y = (1 - v) * H)
  Curlet body width=0.607, height=0.518 -> aspect du/dv = H / (pi * W) = 0.272
"""
import math
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "assets", "creature", "materials", "textures", "curlet", "q1")
S = 4096  # Supersample canvas
FINAL = 2048
ASP = 0.272


def hex_rgb(h):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def lerp_rgb(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / max(1e-6, e1 - e0)))
    return t * t * (3.0 - 2.0 * t)


def uv_px(u, v):
    return (u * S, (1.0 - v) * S)


def cubic_bezier(p0, p1, p2, p3, n=480):
    pts = []
    for i in range(n + 1):
        t = i / n
        mt = 1.0 - t
        u = (mt**3)*p0[0] + 3*(mt**2)*t*p1[0] + 3*mt*(t**2)*p2[0] + (t**3)*p3[0]
        v = (mt**3)*p0[1] + 3*(mt**2)*t*p1[1] + 3*mt*(t**2)*p2[1] + (t**3)*p3[1]
        pts.append((u, v))
    return pts


def draw_tapered_ribbon(d_mask, d_orm, pts_uv, max_w_px, orm_rough_byte=46):
    """Draw smooth tapered variable-width ribbon onto pure grayscale alpha mask (zero dark fringe!)."""
    n = len(pts_uv)
    for i, (u, v) in enumerate(pts_uv):
        t = i / max(1, n - 1)
        prof = (math.sin(t * math.pi) ** 0.72) * (0.76 + 0.24 * math.sin((t - 0.12) * math.pi))
        r = max(1.5, max_w_px * 0.5 * prof)
        cx, cy = uv_px(u, v)
        # Compensate circle rx by ASP so width looks even on the 3D sphere
        d_mask.ellipse([cx - r * ASP * 2.1, cy - r, cx + r * ASP * 2.1, cy + r], fill=255)
        if d_orm is not None:
            d_orm.ellipse([cx - r * ASP * 2.1, cy - r, cx + r * ASP * 2.1, cy + r], fill=orm_rough_byte)


def draw_diamond_mask(d_mask, d_orm, u, v, rv, ratio_w, orm_rough_byte=42):
    cx, cy = uv_px(u, v)
    rx = rv * ASP * S * ratio_w
    ry = rv * S
    pts = [(cx, cy - ry), (cx + rx, cy), (cx, cy + ry), (cx - rx, cy)]
    d_mask.polygon(pts, fill=255)
    if d_orm is not None:
        d_orm.polygon(pts, fill=orm_rough_byte)


def composite_tinted(base_rgb, mask_l, hex_color, opacity=1.0, blur_px=0):
    if blur_px > 0:
        mask_l = mask_l.filter(ImageFilter.GaussianBlur(radius=blur_px))
    if opacity < 1.0:
        mask_l = mask_l.point(lambda a: int(round(a * opacity)))
    solid = Image.new("RGB", base_rgb.size, hex_rgb(hex_color))
    return Image.composite(solid, base_rgb, mask_l)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)

    # 1. Clean pearlescent pastel gradient (mint dome -> opal ice mid -> soft lavender belly)
    c_lav = hex_rgb("#DEC9F0")
    c_ice = hex_rgb("#E1F0F8")
    c_mint = hex_rgb("#CCEBE2")
    c_crown = hex_rgb("#D8F2EA")

    # Build low-res vertical+subtle-horizontal gradient then upscale smoothly (fast & band-free!)
    gw, gh = 256, 256
    grad = Image.new("RGB", (gw, gh))
    px = grad.load()
    for y in range(gh):
        v = 1.0 - y / (gh - 1)
        for x in range(gw):
            u = x / gw
            # Subtle warm-lavender lift on front chin & rear flank for dreamy opal depth
            belly_lift = 0.06 * math.cos((u - 0.5) * 2.0 * math.pi)
            vv = v + belly_lift * (1.0 - smoothstep(0.45, 0.90, v))
            if vv < 0.34:
                col = lerp_rgb(c_lav, c_ice, smoothstep(0.06, 0.34, vv))
            elif vv < 0.62:
                col = lerp_rgb(c_ice, c_mint, smoothstep(0.32, 0.62, vv))
            else:
                col = lerp_rgb(c_mint, c_crown, smoothstep(0.62, 0.96, vv))
            px[x, y] = col
    base = grad.resize((S, S), Image.Resampling.BICUBIC).convert("RGB")
    orm_g = Image.new("L", (S, S), 78)  # ~0.305 soft pearlescent body roughness

    # 2. Flowing aurora flank markings via pure grayscale masks (ZERO dark fringes, ZERO face overlap!)
    m_lav = Image.new("L", (S, S), 0)
    m_wht = Image.new("L", (S, S), 0)
    m_dia = Image.new("L", (S, S), 0)
    dl = ImageDraw.Draw(m_lav)
    dw = ImageDraw.Draw(m_wht)
    dd = ImageDraw.Draw(m_dia)
    do = ImageDraw.Draw(orm_g)

    for center_u, sgn in ((0.275, -1), (0.725, 1)):
        fwd = -sgn
        # Ribbon 1: Upper broad pastel-lavender aurora wave arching smoothly forward-upward
        r1 = cubic_bezier(
            (center_u - fwd * 0.088, 0.35),
            (center_u - fwd * 0.022, 0.54),
            (center_u + fwd * 0.038, 0.60),
            (center_u + fwd * 0.088, 0.50),
        )
        draw_tapered_ribbon(dl, do, r1, 152, orm_rough_byte=44)

        # Ribbon 2: Inner luminous pearl-white sweeping wave
        r2 = cubic_bezier(
            (center_u - fwd * 0.078, 0.30),
            (center_u - fwd * 0.012, 0.47),
            (center_u + fwd * 0.048, 0.51),
            (center_u + fwd * 0.085, 0.44),
        )
        draw_tapered_ribbon(dw, do, r2, 92, orm_rough_byte=38)

        # Ribbon 3: Delicate upper pearl crest wisp
        r3 = cubic_bezier(
            (center_u - fwd * 0.052, 0.55),
            (center_u + fwd * 0.008, 0.64),
            (center_u + fwd * 0.060, 0.62),
            (center_u + fwd * 0.095, 0.54),
        )
        draw_tapered_ribbon(dw, do, r3, 46, orm_rough_byte=40)

        # Crisp luminous 4-point diamond/rhombus crystal emblem nestled cleanly under inner curve
        draw_diamond_mask(dd, do, center_u + fwd * 0.030, 0.375, 0.054, 0.86, orm_rough_byte=34)
        draw_diamond_mask(dd, do, center_u - fwd * 0.026, 0.320, 0.021, 0.86, orm_rough_byte=36)

    base = composite_tinted(base, m_lav, "#D5B6EB", opacity=0.92, blur_px=3)
    base = composite_tinted(base, m_wht, "#F8FDFF", opacity=0.96, blur_px=2)
    base = composite_tinted(base, m_dia, "#FFFFFF", opacity=1.0, blur_px=1)

    orm_g = orm_g.filter(ImageFilter.GaussianBlur(radius=3))
    orm = Image.merge("RGB", (Image.new("L", (S, S), 255), orm_g, Image.new("L", (S, S), 0)))

    # Downsample cleanly 4096 -> 2048
    base_2k = base.resize((FINAL, FINAL), Image.Resampling.LANCZOS)
    orm_2k = orm.resize((FINAL, FINAL), Image.Resampling.LANCZOS)

    p_col = os.path.join(OUT_DIR, "T_Curlet_CUR-010-Q1_BaseColor.png")
    p_orm = os.path.join(OUT_DIR, "T_Curlet_CUR-010-Q1_ORM.png")
    base_2k.save(p_col, "PNG")
    orm_2k.save(p_orm, "PNG")
    print("Saved:", p_col, os.path.getsize(p_col))
    print("Saved:", p_orm, os.path.getsize(p_orm))


if __name__ == "__main__":
    main()
