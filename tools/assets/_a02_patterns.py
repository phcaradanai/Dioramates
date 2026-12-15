"""Aspect-compensated flat-lit 1024x1024 sRGB pattern texture generator for ALL 7 A02 families.

Deterministic spherical UV layout on every body (Blender Z-up, front -Y):
  u = atan2(x, -y) / (2*pi) + 0.5   (u=0.50 front -Y, u=0.25 right flank -X, u=0.75 left flank +X)
  v = (z - zmin) / (zmax - zmin)    (0 bottom, 1 crown; Pillow y = (1 - v) * H)

For a body of width W and height H, 1 radian in longitude covers W/2 metres while v=0..1 covers H metres.
So to draw a geometrically circular emblem at the equator:
  du_per_dv = H / (pi * W)    (aspect_x ~ 0.27..0.40 depending on body family!)

NO studio lighting is baked into any texture — pure board HEX albedo values only.
"""
import math
import os
import sys
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
W = H = 1024


def hex_rgb(h):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def lerp_rgb(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def uv_to_px(u, v):
    return (u * W, (1.0 - v) * H)


def draw_circle_uv(d, u, v, rv, aspect, fill):
    cx, cy = uv_to_px(u, v)
    rx = rv * aspect * W
    ry = rv * H
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=fill)


def draw_ellipse_uv(d, u, v, ru_rel, rv, aspect, angle_deg, fill):
    cx, cy = uv_to_px(u, v)
    rx = ru_rel * rv * aspect * W
    ry = rv * H
    rad = math.radians(angle_deg)
    ca, sa = math.cos(rad), math.sin(rad)
    pts = [
        (cx + rx * math.cos(t) * ca - ry * math.sin(t) * sa,
         cy + rx * math.cos(t) * sa + ry * math.sin(t) * ca)
        for t in [i / 24.0 * 2 * math.pi for i in range(24)]
    ]
    d.polygon(pts, fill=fill)


def draw_teardrop_uv(d, u, v, rv, aspect, angle_deg, fill):
    cx, cy = uv_to_px(u, v)
    rad = math.radians(angle_deg)
    ca, sa = math.cos(rad), math.sin(rad)
    pts = []
    for i in range(24):
        t = i / 24.0 * 2 * math.pi
        lx = 0.62 * math.sin(t) * (0.72 + 0.28 * math.cos(t * 0.5))
        ly = -math.cos(t)
        if math.cos(t) > 0:
            lx *= 1.0 - 0.55 * (math.cos(t) ** 1.6)
        sx = (lx * ca - ly * sa) * rv * aspect * W
        sy = (lx * sa + ly * ca) * rv * H
        pts.append((cx + sx, cy + sy))
    d.polygon(pts, fill=fill)


def draw_clover_uv(d, u, v, rv, aspect, fill):
    cx, cy = uv_to_px(u, v)
    rx_u = rv * aspect * W
    ry_v = rv * H
    for ang in (45, 135, 225, 315):
        rad = math.radians(ang)
        lx = cx + math.cos(rad) * rx_u * 0.52
        ly = cy + math.sin(rad) * ry_v * 0.52
        hrx = rx_u * 0.49
        hry = ry_v * 0.49
        d.ellipse([lx - hrx, ly - hry, lx + hrx, ly + hry], fill=fill)
    pts = [
        (cx, cy + ry_v * 0.25),
        (cx - rx_u * 0.08, cy + ry_v * 0.80),
        (cx - rx_u * 0.22, cy + ry_v * 1.25),
    ]
    d.line(pts, fill=fill, width=max(4, int(ry_v * 0.18)))


def draw_snowflake_uv(d, u, v, rv, aspect, fill):
    cx, cy = uv_to_px(u, v)
    rx_u = rv * aspect * W
    ry_v = rv * H
    w = max(5, int(ry_v * 0.16))
    for i in range(6):
        ang = math.radians(i * 60 - 90)
        ca, sa = math.cos(ang), math.sin(ang)
        ex, ey = cx + ca * rx_u, cy + sa * ry_v
        d.line([(cx, cy), (ex, ey)], fill=fill, width=w)
        tr_x, tr_y = rx_u * 0.075, ry_v * 0.075
        d.ellipse([ex - tr_x, ey - tr_y, ex + tr_x, ey + tr_y], fill=fill)
        for frac, blen in ((0.50, 0.38), (0.76, 0.24)):
            bx, by = cx + ca * rx_u * frac, cy + sa * ry_v * frac
            for side in (-1, 1):
                ba = ang + side * math.radians(48)
                tx, ty = bx + math.cos(ba) * rx_u * blen, by + math.sin(ba) * ry_v * blen
                d.line([(bx, by), (tx, ty)], fill=fill, width=max(3, int(w * 0.82)))
    d.ellipse([cx - rx_u * 0.12, cy - ry_v * 0.12, cx + rx_u * 0.12, cy + ry_v * 0.12], fill=fill)


def draw_star_uv(d, u, v, rv, aspect, fill, rot_deg=0, points=5, inner=0.46):
    cx, cy = uv_to_px(u, v)
    pts = []
    for i in range(points * 2):
        ang = math.radians(-90 + rot_deg + i * (180.0 / points))
        r = rv if i % 2 == 0 else rv * inner
        pts.append((cx + math.cos(ang) * r * aspect * W, cy + math.sin(ang) * r * H))
    d.polygon(pts, fill=fill)


def draw_flower_uv(d, u, v, rv, aspect, petal_rgb, center_rgb, petals=5):
    cx, cy = uv_to_px(u, v)
    for i in range(petals):
        ang = math.radians(i * (360.0 / petals) - 90)
        pu = u + math.cos(ang) * rv * 0.56 * aspect
        pv = v + math.sin(ang) * rv * 0.56
        draw_circle_uv(d, pu, pv, rv * 0.44, aspect, petal_rgb)
    draw_circle_uv(d, u, v, rv * 0.30, aspect, center_rgb)


def draw_heart_uv(d, u, v, rv, aspect, fill):
    draw_circle_uv(d, u - rv * 0.42 * aspect, v + rv * 0.25, rv * 0.46, aspect, fill)
    draw_circle_uv(d, u + rv * 0.42 * aspect, v + rv * 0.25, rv * 0.46, aspect, fill)
    cx, cy = uv_to_px(u, v)
    pts = [
        (cx - rv * 0.86 * aspect * W, cy - rv * 0.10 * H),
        (cx + rv * 0.86 * aspect * W, cy - rv * 0.10 * H),
        (cx, cy + rv * 0.96 * H),
    ]
    d.polygon(pts, fill=fill)


def draw_wave_band(d, v_base, amp, thickness_px, color, phase=0.0, waves=2.0):
    pts = []
    for i in range(129):
        u = i / 128.0
        vv = v_base + amp * math.sin(u * 2.0 * math.pi * waves + phase)
        pts.append(uv_to_px(u, vv))
    d.line(pts, fill=color, width=thickness_px, joint="curve")


def draw_belly_scallop_fill(im, v_top, amp, waves, fill_rgb, phase=0.0, soft_px=2):
    """Fill cleanly from v=0 up to a smooth scalloped wave contour (true creamy lower belly)."""
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    poly = [(0, H)]
    for i in range(129):
        u = i / 128.0
        vv = v_top + amp * math.sin(u * 2.0 * math.pi * waves + phase)
        poly.append(uv_to_px(u, vv))
    poly.append((W, H))
    od.polygon(poly, fill=(*fill_rgb, 255))
    if soft_px > 0:
        overlay = overlay.filter(ImageFilter.GaussianBlur(radius=soft_px))
    im.paste(Image.alpha_composite(im.convert("RGBA"), overlay).convert("RGB"))


def draw_tapered_swoosh_uv(d, pts_uv, width_px_fn, fill_rgb, aspect=1.0):
    """Smooth variable-width tapered curve via overlapping ellipses along polyline."""
    if len(pts_uv) < 2:
        return
    # Resample smoothly
    dense = []
    for (u0, v0), (u1, v1) in zip(pts_uv[:-1], pts_uv[1:]):
        for s in range(10):
            t = s / 10.0
            dense.append((u0 + (u1 - u0) * t, v0 + (v1 - v0) * t))
    dense.append(pts_uv[-1])
    n = len(dense)
    for i, (u, v) in enumerate(dense):
        t = i / max(1, n - 1)
        r = max(1.5, width_px_fn(t) * 0.5)
        cx, cy = uv_to_px(u, v)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fill_rgb)


def draw_curl_spiral_uv(d, u_ctr, v_ctr, r_max_v, turns, aspect, dir_sign, width_px, fill_rgb, taper=True):
    """Clean curled ocean-wave / wind-swirl / ammonite spiral with optional smooth taper."""
    pts = []
    steps = 72
    for i in range(steps):
        t = i / (steps - 1)
        ang = t * turns * 2.0 * math.pi * dir_sign
        rv = (0.14 + 0.86 * t) * r_max_v
        pts.append((u_ctr + math.cos(ang) * rv * aspect, v_ctr + math.sin(ang) * rv))
    if taper:
        draw_tapered_swoosh_uv(d, pts, lambda t: width_px * (0.35 + 0.65 * math.sin(t * math.pi * 0.92)), fill_rgb, aspect)
    else:
        px_pts = [uv_to_px(u, v) for u, v in pts]
        d.line(px_pts, fill=fill_rgb, width=int(width_px), joint="curve")


def draw_vine_filigree_uv(d, u_start, v_start, u_end, v_end, aspect, fill_rgb, stem_w=10, leaf_rv=0.044):
    """Organic curved botanical vine stem with alternating teardrop leaves."""
    pts = []
    for i in range(25):
        t = i / 24.0
        u = u_start + (u_end - u_start) * t
        v = v_start + (v_end - v_start) * t + 0.055 * math.sin(t * math.pi * 1.65)
        pts.append((u, v))
    draw_tapered_swoosh_uv(d, pts, lambda t: stem_w * (1.0 - 0.35 * t), fill_rgb, aspect)
    for frac, ang_off in ((0.22, -48), (0.44, 46), (0.66, -42), (0.86, 36)):
        idx = min(len(pts) - 1, int(frac * (len(pts) - 1)))
        pu, pv = pts[idx]
        draw_teardrop_uv(d, pu, pv + (0.025 if ang_off < 0 else -0.022), leaf_rv * (1.05 - 0.25 * frac), aspect, ang_off, fill_rgb)


def draw_pottery_chevron_uv(d, u_center, v_center, span_u, h_v, aspect, fill_rgb, accent_rgb):
    """Bold geometric terracotta pottery diamonds + stepped zig-zag ribbon."""
    # Zig-zag ribbon
    pts = []
    segs = 6
    for i in range(segs + 1):
        t = i / segs
        u = u_center + (t - 0.5) * span_u
        v = v_center + (h_v * 0.48 if i % 2 == 0 else -h_v * 0.48)
        pts.append(uv_to_px(u, v))
    d.line(pts, fill=fill_rgb, width=18, joint="curve")
    # Accompanying nested diamonds above/below
    for du, dv, rv, col in (
        (-span_u * 0.22, h_v * 1.15, 0.058, fill_rgb),
        (0.0, h_v * 1.28, 0.068, fill_rgb),
        (span_u * 0.22, h_v * 1.15, 0.058, accent_rgb),
        (0.0, h_v * 1.28, 0.032, accent_rgb),
    ):
        draw_star_uv(d, u_center + du, v_center + dv, rv, aspect, col, points=4, inner=0.68)


def fill_vertical_gradient(hex_bot, hex_top, mid_hex=None):
    im = Image.new("RGB", (W, H), hex_rgb(hex_bot))
    px = im.load()
    cb, ct = hex_rgb(hex_bot), hex_rgb(hex_top)
    cm = hex_rgb(mid_hex) if mid_hex else None
    for y in range(H):
        v = 1.0 - y / (H - 1)
        if cm:
            col = lerp_rgb(cb, cm, v * 2.0) if v < 0.5 else lerp_rgb(cm, ct, (v - 0.5) * 2.0)
        else:
            col = lerp_rgb(cb, ct, v)
        for x in range(W):
            px[x, y] = col
    return im


def fill_aurora_gradient(c_ice, c_mint, c_lilac, c_cream):
    ri, rm, rl, rc = hex_rgb(c_ice), hex_rgb(c_mint), hex_rgb(c_lilac), hex_rgb(c_cream)
    im = Image.new("RGB", (W, H), ri)
    px = im.load()
    for y in range(H):
        v = 1.0 - y / (H - 1)
        for x in range(W):
            u = x / W
            ang = u * 2.0 * math.pi
            w1 = 0.5 + 0.5 * math.sin(ang * 1.0 + 1.3 * v)
            w2 = 0.5 + 0.5 * math.cos(ang * 1.0 - 1.4 * v + 0.4)
            col = lerp_rgb(ri, rm, max(0.0, (v * 1.18 - 0.04) * 0.96 * w1))
            col = lerp_rgb(col, rl, max(0.0, (1.0 - v * 0.58) * 0.78 * w2))
            halo = max(0.0, 1.0 - ((v - 0.64) ** 2) * 6.8) * 0.30
            col = lerp_rgb(col, rc, halo)
            px[x, y] = col
    return im


def draw_aurora_ribbons(im, c_glow, c_lilac, c_cream, flank_us=(0.25, 0.75)):
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    for u_base, sgn in ((flank_us[0], 1), (flank_us[1], -1)):
        for dv, amp, width, hx, alpha in (
            (0.07, 0.11, 30, c_glow, 215),
            (-0.05, 0.08, 22, c_lilac, 180),
            (0.16, 0.07, 16, c_cream, 155),
        ):
            pts = []
            for i in range(40):
                t = i / 39.0
                uu = u_base + sgn * (t - 0.5) * 0.28
                vv = 0.44 + dv + amp * math.sin(t * math.pi * 1.18)
                pts.append(uv_to_px(uu, vv))
            od.line(pts, fill=(*hex_rgb(hx), alpha), width=width, joint="curve")
    overlay = overlay.filter(ImageFilter.GaussianBlur(radius=3))
    return Image.alpha_composite(im.convert("RGBA"), overlay).convert("RGB")


def save_tex(family, name, im):
    out_dir = os.path.join(ROOT, "assets", "creature", "materials", "textures", family)
    os.makedirs(out_dir, exist_ok=True)
    p = os.path.join(out_dir, name)
    im.save(p, "PNG")
    return p


def gen_curlet():
    # Curlet body W=0.607, H=0.518 -> aspect = H/(pi*W) ≈ 0.272
    asp = 0.272
    out = []

    # CUR-002 Beanlet freckles
    im = Image.new("RGB", (W, H), hex_rgb("#C7DDA8"))
    d = ImageDraw.Draw(im)
    dot = hex_rgb("#83AE78")
    for sgn in (1, -1):
        u0 = 0.5 + sgn * -0.155
        for du, dv, rv in ((0.0, 0.0, 0.014), (0.014, 0.022, 0.010), (-0.012, 0.026, 0.009), (0.008, -0.020, 0.010), (-0.016, -0.016, 0.011), (0.024, 0.004, 0.008)):
            draw_circle_uv(d, u0 + sgn * du, 0.37 + dv, rv, asp, dot)
    out.append(save_tex("curlet", "T_Curlet_CUR-002_BaseColor.png", im))

    # CUR-003 Berrybud teardrop seeds
    im = Image.new("RGB", (W, H), hex_rgb("#E9AFC0"))
    d = ImageDraw.Draw(im)
    seed = hex_rgb("#BD7898")
    for u0, ang_s in ((0.24, -1), (0.76, 1)):
        for du, dv, rv, ang in ((0.0, 0.14, 0.036, 22), (0.04, 0.05, 0.030, 14), (-0.04, 0.01, 0.028, 28), (0.02, -0.07, 0.030, 10), (-0.05, 0.12, 0.024, 30)):
            draw_teardrop_uv(d, u0 + du, 0.50 + dv, rv, asp, ang * ang_s, seed)
    out.append(save_tex("curlet", "T_Curlet_CUR-003_BaseColor.png", im))

    # CUR-004 Cloverkin crisp round 4-leaf clover emblem
    im = Image.new("RGB", (W, H), hex_rgb("#C4E2CE"))
    d = ImageDraw.Draw(im)
    for u0 in (0.27, 0.73):
        draw_clover_uv(d, u0, 0.42, 0.072, asp, hex_rgb("#68A88C"))
    out.append(save_tex("curlet", "T_Curlet_CUR-004_BaseColor.png", im))

    # CUR-006 Frostbud bold undistorted 6-point white snowflake (shifted forward for 3/4 readability)
    im = fill_vertical_gradient("#B8D9E8", "#C8E4EE", "#D3ECF4")
    d = ImageDraw.Draw(im)
    snow = hex_rgb("#FFFFFF")
    for u0 in (0.30, 0.70):
        draw_snowflake_uv(d, u0, 0.54, 0.112, asp, snow)
    for u0 in (0.20, 0.80):
        draw_snowflake_uv(d, u0, 0.39, 0.042, asp, lerp_rgb(hex_rgb("#CCE7EF"), snow, 0.92))
    for u0 in (0.36, 0.64):
        draw_snowflake_uv(d, u0, 0.68, 0.036, asp, lerp_rgb(hex_rgb("#CCE7EF"), snow, 0.92))
    out.append(save_tex("curlet", "T_Curlet_CUR-006_BaseColor.png", im))

    # CUR-007 Sporelet soft round dusty-rose flank spore dots
    im = Image.new("RGB", (W, H), hex_rgb("#EAD8C3"))
    d = ImageDraw.Draw(im)
    dot = lerp_rgb(hex_rgb("#EAD8C3"), hex_rgb("#C99185"), 0.78)
    for u0 in (0.24, 0.76):
        for du, dv, rv in ((0.0, 0.13, 0.038), (0.045, 0.04, 0.025), (-0.04, 0.03, 0.022), (0.015, -0.06, 0.018), (-0.065, 0.14, 0.019), (0.055, 0.17, 0.016)):
            draw_circle_uv(d, u0 + du, 0.50 + dv, rv, asp, dot)
    out.append(save_tex("curlet", "T_Curlet_CUR-007_BaseColor.png", im.filter(ImageFilter.GaussianBlur(radius=2))))

    # CUR-008 Amberhorn undistorted dappled autumn spots
    im = Image.new("RGB", (W, H), hex_rgb("#EBC39A"))
    d = ImageDraw.Draw(im)
    spot = lerp_rgb(hex_rgb("#EBC39A"), hex_rgb("#CB916C"), 0.82)
    for u0, sgn in ((0.24, -1), (0.76, 1)):
        for du, dv, rr, rv, ang in ((0.0, 0.10, 1.25, 0.046, 20), (0.045, 0.01, 1.15, 0.032, 10), (-0.045, 0.0, 1.15, 0.028, 30), (0.01, -0.09, 1.10, 0.024, 15), (-0.065, 0.12, 1.10, 0.022, 22)):
            draw_ellipse_uv(d, u0 + du, 0.49 + dv, rr, rv, asp, ang * sgn, spot)
    out.append(save_tex("curlet", "T_Curlet_CUR-008_BaseColor.png", im.filter(ImageFilter.GaussianBlur(radius=1.5))))

    # CUR-009 Moonpetal prominent undistorted warm-cream 5-point flank stars (shifted forward for 3/4)
    im = fill_vertical_gradient("#BEB2E3", "#D0C4EA")
    d = ImageDraw.Draw(im)
    star = hex_rgb("#FFF3CC")
    for u0, sgn in ((0.32, 1), (0.68, -1)):
        draw_star_uv(d, u0, 0.56, 0.076, asp, star, rot_deg=-10 * sgn)
        draw_star_uv(d, u0 - 0.055 * sgn, 0.41, 0.044, asp, star, rot_deg=12 * sgn)
        draw_star_uv(d, u0 + 0.042 * sgn, 0.44, 0.026, asp, star, rot_deg=22 * sgn)
    out.append(save_tex("curlet", "T_Curlet_CUR-009_BaseColor.png", im))

    # CUR-010 Aurorabloom rich pastel aurora gradient + luminous tapered ribbons + diamond flecks
    im = fill_aurora_gradient("#CBE3F5", "#9ADEC8", "#CFAEEB", "#F8E0A0")
    im = draw_aurora_ribbons(im, "#FFFFFF", "#CFAEEB", "#F8E0A0", flank_us=(0.30, 0.70))
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.32, 1), (0.68, -1)):
        draw_tapered_swoosh_uv(
            d,
            [(u0 - sgn * 0.08, 0.34), (u0, 0.45), (u0 + sgn * 0.09, 0.56)],
            lambda t: 24.0 * math.sin(t * math.pi),
            hex_rgb("#FFFFFF"),
            asp,
        )
        draw_star_uv(d, u0 + sgn * 0.01, 0.40, 0.040, asp, hex_rgb("#FFFFFF"), points=4, inner=0.34)
        draw_star_uv(d, u0 - sgn * 0.04, 0.64, 0.028, asp, hex_rgb("#F8E0A0"), points=4, inner=0.34)
        draw_star_uv(d, u0 + sgn * 0.05, 0.54, 0.020, asp, hex_rgb("#FFF9E0"), points=4, inner=0.36)
    out.append(save_tex("curlet", "T_Curlet_CUR-010_BaseColor.png", im))
    return out


if __name__ == "__main__":
    res = gen_curlet()
    print(f"Generated {len(res)} Curlet pattern textures.")
