"""Generate clean, flat-lit 1024x1024 sRGB base-color UV pattern textures for A02 Curlet variants.

Deterministic spherical UV layout on Curlet's body (Blender space Z-up, front -Y):
  u = atan2(x, -y) / (2*pi) + 0.5   (u=0.50 is front -Y, u=0.25 is right flank -X facing 3/4 cam,
                                     u=0.75 is left flank +X, u=0.0/1.0 is rear +Y)
  v = (z - zmin) / (zmax - zmin)    (0 = bottom, 1 = crown; Pillow y = (1 - v) * H)

NO studio lighting is baked into these textures — pure board HEX albedo values only.
"""
import math
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "assets", "creature", "materials", "textures", "curlet")
W = H = 1024


def hex_rgb(h):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def lerp_rgb(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def uv_to_px(u, v):
    return (u * W, (1.0 - v) * H)


def draw_teardrop(d, cx, cy, size, angle_deg, fill):
    rad = math.radians(angle_deg)
    ca, sa = math.cos(rad), math.sin(rad)
    pts = []
    for i in range(28):
        t = i / 28.0 * 2.0 * math.pi
        lx = size * 0.58 * math.sin(t) * (0.72 + 0.28 * math.cos(t * 0.5))
        ly = -size * math.cos(t)
        if math.cos(t) > 0:
            lx *= 1.0 - 0.55 * (math.cos(t) ** 1.6)
        px = cx + lx * ca - ly * sa
        py = cy + lx * sa + ly * ca
        pts.append((px, py))
    d.polygon(pts, fill=fill)


def draw_clover(d, cx, cy, r, fill):
    for ang in (45, 135, 225, 315):
        rad = math.radians(ang)
        lx = cx + math.cos(rad) * r * 0.52
        ly = cy + math.sin(rad) * r * 0.52
        hr = r * 0.48
        d.ellipse([lx - hr, ly - hr, lx + hr, ly + hr], fill=fill)
    # tiny curved stem
    stem = [
        (cx, cy + r * 0.25),
        (cx - r * 0.08, cy + r * 0.75),
        (cx - r * 0.22, cy + r * 1.15),
    ]
    d.line(stem, fill=fill, width=max(4, int(r * 0.16)), joint="curve")


def draw_snowflake(d, cx, cy, r, fill):
    w = max(5, int(r * 0.14))
    for i in range(6):
        ang = math.radians(i * 60 - 90)
        ca, sa = math.cos(ang), math.sin(ang)
        ex, ey = cx + ca * r, cy + sa * r
        d.line([(cx, cy), (ex, ey)], fill=fill, width=w)
        # rounded tip
        tr = w * 0.5
        d.ellipse([ex - tr, ey - tr, ex + tr, ey + tr], fill=fill)
        # side chevron branches at 55% and 78%
        for frac, blen in ((0.52, r * 0.34), (0.76, r * 0.22)):
            bx, by = cx + ca * r * frac, cy + sa * r * frac
            for side in (-1, 1):
                ba = ang + side * math.radians(48)
                tx, ty = bx + math.cos(ba) * blen, by + math.sin(ba) * blen
                d.line([(bx, by), (tx, ty)], fill=fill, width=max(3, int(w * 0.78)))
                d.ellipse([tx - tr * 0.8, ty - tr * 0.8, tx + tr * 0.8, ty + tr * 0.8], fill=fill)
    cr = w * 0.9
    d.ellipse([cx - cr, cy - cr, cx + cr, cy + cr], fill=fill)


def draw_star(d, cx, cy, outer_r, inner_r, fill, rot_deg=-90):
    pts = []
    for i in range(10):
        ang = math.radians(rot_deg + i * 36)
        r = outer_r if i % 2 == 0 else inner_r
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    d.polygon(pts, fill=fill)


def make_cur_002():
    base = hex_rgb("#C7DDA8")
    dot = hex_rgb("#83AE78")
    im = Image.new("RGB", (W, H), base)
    d = ImageDraw.Draw(im)
    # Subtle clustered cheek/flank freckles (visible on right flank u~0.33 and mirrored left flank u~0.67)
    freckles = [
        (0.355, 0.37, 8), (0.372, 0.39, 6), (0.340, 0.395, 5), (0.362, 0.35, 5), (0.335, 0.355, 6),
        (0.382, 0.362, 4), (0.315, 0.375, 5),
        (0.645, 0.37, 8), (0.628, 0.39, 6), (0.660, 0.395, 5), (0.638, 0.35, 5), (0.665, 0.355, 6),
        (0.618, 0.362, 4), (0.685, 0.375, 5),
    ]
    for u, v, r in freckles:
        cx, cy = uv_to_px(u, v)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=lerp_rgb(base, dot, 0.85))
    return im


def make_cur_003():
    base = hex_rgb("#E9AFC0")
    seed = hex_rgb("#BD7898")
    im = Image.new("RGB", (W, H), base)
    d = ImageDraw.Draw(im)
    spots = [
        (0.24, 0.62, 26, -24), (0.29, 0.56, 22, -16), (0.21, 0.51, 20, -28),
        (0.27, 0.45, 22, -12), (0.18, 0.60, 17, -30), (0.32, 0.66, 16, -15),
        (0.76, 0.62, 26, 24), (0.71, 0.56, 22, 16), (0.79, 0.51, 20, 28),
        (0.73, 0.45, 22, 12), (0.82, 0.60, 17, 30), (0.68, 0.66, 16, 15),
    ]
    for u, v, sz, ang in spots:
        cx, cy = uv_to_px(u, v)
        draw_teardrop(d, cx, cy, sz, ang, seed)
    return im


def make_cur_004():
    base = hex_rgb("#C4E2CE")
    clover = hex_rgb("#68A88C")
    im = Image.new("RGB", (W, H), base)
    d = ImageDraw.Draw(im)
    for u, v, r in ((0.27, 0.42, 48), (0.73, 0.42, 48)):
        cx, cy = uv_to_px(u, v)
        draw_clover(d, cx, cy, r, clover)
    return im


def make_cur_006():
    base = hex_rgb("#CCE7EF")
    snow = hex_rgb("#F8FFFF")
    im = Image.new("RGB", (W, H), base)
    d = ImageDraw.Draw(im)
    for u, v, r in ((0.26, 0.52, 74), (0.74, 0.52, 74)):
        cx, cy = uv_to_px(u, v)
        draw_snowflake(d, cx, cy, r, snow)
    # Two smaller companion flakes
    for u, v, r in ((0.16, 0.40, 24), (0.84, 0.40, 24), (0.32, 0.70, 20), (0.68, 0.70, 20)):
        cx, cy = uv_to_px(u, v)
        draw_snowflake(d, cx, cy, r, lerp_rgb(base, snow, 0.80))
    return im


def make_cur_007():
    base = hex_rgb("#EAD8C3")
    dot = hex_rgb("#C99185")
    im = Image.new("RGB", (W, H), base)
    d = ImageDraw.Draw(im)
    spores = [
        (0.24, 0.61, 26), (0.30, 0.54, 18), (0.20, 0.52, 16), (0.27, 0.44, 12),
        (0.16, 0.63, 14), (0.32, 0.68, 12),
        (0.76, 0.61, 26), (0.70, 0.54, 18), (0.80, 0.52, 16), (0.73, 0.44, 12),
        (0.84, 0.63, 14), (0.68, 0.68, 12),
    ]
    for u, v, r in spores:
        cx, cy = uv_to_px(u, v)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=lerp_rgb(base, dot, 0.55))
    return im.filter(ImageFilter.GaussianBlur(radius=3))


def make_cur_008():
    base = hex_rgb("#EBC39A")
    spot = hex_rgb("#CB916C")
    im = Image.new("RGB", (W, H), base)
    d = ImageDraw.Draw(im)
    dapples = [
        (0.24, 0.58, 38, 28, -22), (0.29, 0.50, 26, 20, -10), (0.19, 0.49, 24, 18, -32),
        (0.25, 0.40, 20, 15, -14), (0.16, 0.60, 18, 14, -25), (0.31, 0.66, 16, 12, -15),
        (0.76, 0.58, 38, 28, 22), (0.71, 0.50, 26, 20, 10), (0.81, 0.49, 24, 18, 32),
        (0.75, 0.40, 20, 15, 14), (0.84, 0.60, 18, 14, 25), (0.69, 0.66, 16, 12, 15),
    ]
    for u, v, rx, ry, ang in dapples:
        cx, cy = uv_to_px(u, v)
        rad = math.radians(ang)
        ca, sa = math.cos(rad), math.sin(rad)
        pts = [
            (cx + rx * math.cos(t) * ca - ry * math.sin(t) * sa,
             cy + rx * math.cos(t) * sa + ry * math.sin(t) * ca)
            for t in [i / 24.0 * 2 * math.pi for i in range(24)]
        ]
        d.polygon(pts, fill=lerp_rgb(base, spot, 0.72))
    return im.filter(ImageFilter.GaussianBlur(radius=1.5))


def make_cur_009():
    top_col = hex_rgb("#D4C9EA")
    bot_col = hex_rgb("#C9C0E6")
    star = hex_rgb("#F1E8CE")
    im = Image.new("RGB", (W, H), top_col)
    px = im.load()
    for y in range(H):
        t = y / (H - 1)
        col = lerp_rgb(top_col, bot_col, t)
        for x in range(W):
            px[x, y] = col
    d = ImageDraw.Draw(im)
    for u, v, ro, ri, rot in (
        (0.28, 0.57, 34, 16, -12),
        (0.22, 0.44, 20, 9, 10),
        (0.32, 0.47, 13, 6, 22),
        (0.72, 0.57, 34, 16, 12),
        (0.78, 0.44, 20, 9, -10),
        (0.68, 0.47, 13, 6, -22),
    ):
        cx, cy = uv_to_px(u, v)
        draw_star(d, cx, cy, ro, ri, star, rot_deg=-90 + rot)
    return im


def make_cur_010():
    c_ice = hex_rgb("#E0E9F3")
    c_mint = hex_rgb("#A8DCCB")
    c_lilac = hex_rgb("#DDBCEB")
    c_cream = hex_rgb("#F7E5B6")
    c_glow = hex_rgb("#F8FFFF")

    im = Image.new("RGB", (W, H), c_ice)
    px = im.load()
    for y in range(H):
        v = 1.0 - y / (H - 1)
        for x in range(W):
            u = x / W
            # Smooth wrapped horizontal phase (seamless across rear seam u=0/1)
            ang = u * 2.0 * math.pi
            w1 = 0.5 + 0.5 * math.sin(ang + 1.2 * v)
            w2 = 0.5 + 0.5 * math.cos(ang - 1.5 * v)
            col = lerp_rgb(c_ice, c_mint, max(0.0, (v - 0.15) * 0.85 * w1))
            col = lerp_rgb(col, c_lilac, max(0.0, (1.0 - v * 0.8) * 0.55 * w2))
            # subtle warm cream halo near crown/flank highlight
            glow = max(0.0, 1.0 - ((v - 0.65) ** 2) * 8.0) * 0.18
            col = lerp_rgb(col, c_cream, glow)
            px[x, y] = col

    # Flowing luminous pastel aurora ribbons across both flanks
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    for side_sign, u_base in ((-1, 0.25), (1, 0.75)):
        for idx, (dv, amp, width, rgb, alpha) in enumerate((
            (0.08, 0.09, 26, c_glow, 175),
            (-0.04, 0.07, 18, c_lilac, 145),
            (0.18, 0.06, 14, c_cream, 130),
        )):
            pts = []
            for i in range(40):
                t = i / 39.0
                uu = u_base + side_sign * (t - 0.5) * 0.28
                vv = 0.44 + dv + amp * math.sin(t * math.pi * 1.15)
                pts.append(uv_to_px(uu, vv))
            od.line(pts, fill=(*rgb, alpha), width=width, joint="curve")
    overlay = overlay.filter(ImageFilter.GaussianBlur(radius=4))
    im = Image.alpha_composite(im.convert("RGBA"), overlay).convert("RGB")
    return im


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    jobs = [
        ("T_Curlet_CUR-002_BaseColor.png", make_cur_002),
        ("T_Curlet_CUR-003_BaseColor.png", make_cur_003),
        ("T_Curlet_CUR-004_BaseColor.png", make_cur_004),
        ("T_Curlet_CUR-006_BaseColor.png", make_cur_006),
        ("T_Curlet_CUR-007_BaseColor.png", make_cur_007),
        ("T_Curlet_CUR-008_BaseColor.png", make_cur_008),
        ("T_Curlet_CUR-009_BaseColor.png", make_cur_009),
        ("T_Curlet_CUR-010_BaseColor.png", make_cur_010),
    ]
    for fn, fn_build in jobs:
        out = os.path.join(OUT_DIR, fn)
        im = fn_build()
        im.save(out, "PNG")
        print(f"Wrote {fn}: {im.size}, {os.path.getsize(out)} bytes")


if __name__ == "__main__":
    main()
