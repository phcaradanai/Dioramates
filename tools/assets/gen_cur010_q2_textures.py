"""Generate supersampled textures for CUR-010 Aurorabloom Q2 (Absolute Visual Fidelity Standard).

Outputs under assets/creature/materials/textures/curlet/q2/:
  1. T_Curlet_CUR-010-Q2_BaseColor.png (2048x2048 sRGB, drawn at 4096x4096):
     - Exact seafoam-mint dome -> opal ice-mint mid -> pastel lavender belly/chin
     - Seamless airbrushed rosy blush cheeks (zero floating disc edge!)
     - Diagonal upward-forward S-wave aurora ribbons + bold crystal diamond (ZERO face overlap!)
  2. T_Curlet_CUR-010-Q2_ORM.png (2048x2048 Non-Color):
     - R=AO 1.0, G=Roughness (0.42 silky pearl vinyl / 0.27 satin aurora ribbons), B=0 dielectric
  3. T_Curlet_CUR-010-Q2_Eye.png (512x512 sRGB, drawn at 1024x1024):
     - Glossy plum-violet iris + soft mauve lower glow + upper-left oval catchlight + lower-right pearl dot
"""
import math
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "assets", "creature", "materials", "textures", "curlet", "q2")
S = 4096
FINAL = 2048
# Mochi-orb body W=0.625, H=0.512 -> aspect du/dv = H / (pi * W) = 0.261
ASP = 0.261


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


def cubic_bezier(p0, p1, p2, p3, n=520):
    pts = []
    for i in range(n + 1):
        t = i / n
        mt = 1.0 - t
        u = (mt**3)*p0[0] + 3*(mt**2)*t*p1[0] + 3*mt*(t**2)*p2[0] + (t**3)*p3[0]
        v = (mt**3)*p0[1] + 3*(mt**2)*t*p1[1] + 3*mt*(t**2)*p2[1] + (t**3)*p3[1]
        pts.append((u, v))
    return pts


def draw_s_ribbon(d_mask, d_orm, pts_uv, max_w_px, orm_rough_byte=68, taper_end=True):
    n = len(pts_uv)
    for i, (u, v) in enumerate(pts_uv):
        t = i / max(1, n - 1)
        if taper_end:
            prof = (math.sin(t * math.pi) ** 0.62) * (0.80 + 0.20 * math.sin((t - 0.18) * math.pi))
        else:
            prof = (1.0 - (t ** 1.65)) * 0.85 + 0.15
        r = max(2.0, max_w_px * 0.5 * prof)
        cx, cy = uv_px(u, v)
        rx = r * ASP * 2.05
        d_mask.ellipse([cx - rx, cy - r, cx + rx, cy + r], fill=255)
        if d_orm is not None:
            d_orm.ellipse([cx - rx, cy - r, cx + rx, cy + r], fill=orm_rough_byte)


def draw_diamond(d_mask, d_orm, u, v, rv, ratio_w, orm_rough_byte=58):
    cx, cy = uv_px(u, v)
    rx = rv * ASP * S * ratio_w
    ry = rv * S
    d_mask.polygon([(cx, cy - ry), (cx + rx, cy), (cx, cy + ry), (cx - rx, cy)], fill=255)
    if d_orm is not None:
        d_orm.polygon([(cx, cy - ry), (cx + rx, cy), (cx, cy + ry), (cx - rx, cy)], fill=orm_rough_byte)


def composite_tinted(base_rgb, mask_l, hex_color, opacity=1.0, blur_px=0):
    if blur_px > 0:
        mask_l = mask_l.filter(ImageFilter.GaussianBlur(radius=blur_px))
    if opacity < 1.0:
        mask_l = mask_l.point(lambda a: int(round(a * opacity)))
    return Image.composite(Image.new("RGB", base_rgb.size, hex_rgb(hex_color)), base_rgb, mask_l)


def gen_body_and_orm():
    c_lav = hex_rgb("#DECDEF")
    c_lav_front = hex_rgb("#E6D9F4")
    c_ice = hex_rgb("#E0F0F5")
    c_mint = hex_rgb("#D2EFE7")
    c_crown = hex_rgb("#DCF4ED")

    gw, gh = 256, 256
    grad = Image.new("RGB", (gw, gh))
    px = grad.load()
    for y in range(gh):
        v = 1.0 - y / (gh - 1)
        for x in range(gw):
            u = x / gw
            front_w = 0.5 + 0.5 * math.cos((u - 0.5) * 2.0 * math.pi)
            # Soft dreamy lavender rises slightly higher around the lower-front face chin
            chin_lift = 0.095 * (front_w ** 1.8) * (1.0 - smoothstep(0.42, 0.85, v))
            vv = v - chin_lift
            bot_col = lerp_rgb(c_lav, c_lav_front, front_w)
            if vv < 0.30:
                col = lerp_rgb(bot_col, c_ice, smoothstep(0.06, 0.30, vv))
            elif vv < 0.56:
                col = lerp_rgb(c_ice, c_mint, smoothstep(0.28, 0.56, vv))
            else:
                col = lerp_rgb(c_mint, c_crown, smoothstep(0.56, 0.96, vv))
            px[x, y] = col
    base = grad.resize((S, S), Image.Resampling.BICUBIC).convert("RGB")

    # Silky matte-pearlescent body roughness ~0.42 (byte 108) -> ribbons ~0.27 (byte 68)
    orm_g = Image.new("L", (S, S), 108)
    do = ImageDraw.Draw(orm_g)

    m_lav = Image.new("L", (S, S), 0)
    m_pearl = Image.new("L", (S, S), 0)
    m_wisp = Image.new("L", (S, S), 0)
    m_dia = Image.new("L", (S, S), 0)
    m_blush = Image.new("L", (S, S), 0)
    dl = ImageDraw.Draw(m_lav)
    dp = ImageDraw.Draw(m_pearl)
    dw = ImageDraw.Draw(m_wisp)
    dd = ImageDraw.Draw(m_dia)
    db = ImageDraw.Draw(m_blush)

    # Diagonal UPWARD-FORWARD aurora flank ribbons (tail=rear -> shoulder=fwd)
    # On right flank (-X, u=0.25): rear is lower u (0.12), front is higher u (0.38) -> fwd = +1
    # On left flank  (+X, u=0.75): rear is higher u (0.88), front is lower u (0.62) -> fwd = -1
    for flank_u, fwd in ((0.25, 1), (0.75, -1)):
        # 1. Bold wide soft lavender-lilac diagonal S-ribbon
        r_lav = cubic_bezier(
            (flank_u - fwd * 0.125, 0.34),
            (flank_u - fwd * 0.055, 0.42),
            (flank_u + fwd * 0.020, 0.56),
            (flank_u + fwd * 0.105, 0.60),
        )
        draw_s_ribbon(dl, do, r_lav, 260, orm_rough_byte=68, taper_end=True)

        # 2. Lower luminous pearl-ice flowing S-ribbon cradling below the lavender wave
        r_prl = cubic_bezier(
            (flank_u - fwd * 0.095, 0.21),
            (flank_u - fwd * 0.020, 0.36),
            (flank_u + fwd * 0.038, 0.50),
            (flank_u + fwd * 0.118, 0.55),
        )
        draw_s_ribbon(dp, do, r_prl, 165, orm_rough_byte=62, taper_end=True)

        # 3. Delicate upper pearl-white wisp near top of shoulder
        r_wsp = cubic_bezier(
            (flank_u - fwd * 0.085, 0.46),
            (flank_u - fwd * 0.015, 0.60),
            (flank_u + fwd * 0.045, 0.66),
            (flank_u + fwd * 0.105, 0.64),
        )
        draw_s_ribbon(dw, do, r_wsp, 64, orm_rough_byte=64, taper_end=True)

        # 4. Bold luminous 4-point diamond/rhombus right under lower curve
        draw_diamond(dd, do, flank_u + fwd * 0.092, 0.365, 0.068, 0.82, orm_rough_byte=58)
        draw_diamond(dd, do, flank_u + fwd * 0.035, 0.285, 0.024, 0.82, orm_rough_byte=58)

    # Seamless airbrushed pastel-pink blush cheeks baked directly into BaseColor!
    # At x=+-0.185, y~=-0.245 -> u = 0.50 +- 0.102, v ~= 0.315 (right below outer lower eye corner)
    for cu in (0.50 - 0.102, 0.50 + 0.102):
        cx, cy = uv_px(cu, 0.315)
        rx = 0.036 * S * ASP * 2.10
        ry = 0.036 * S
        db.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)

    # Soft dreamy feathering (zero dark fringes!)
    base = composite_tinted(base, m_lav, "#D7B5EC", opacity=0.78, blur_px=18)
    base = composite_tinted(base, m_pearl, "#F0FAFB", opacity=0.90, blur_px=10)
    base = composite_tinted(base, m_wisp, "#F5FCFD", opacity=0.88, blur_px=8)
    base = composite_tinted(base, m_dia, "#F4FCFD", opacity=0.96, blur_px=3)
    base = composite_tinted(base, m_blush, "#F2B4C6", opacity=0.78, blur_px=42)

    orm_g = orm_g.filter(ImageFilter.GaussianBlur(radius=6))
    orm = Image.merge("RGB", (Image.new("L", (S, S), 255), orm_g, Image.new("L", (S, S), 0)))

    p_col = os.path.join(OUT_DIR, "T_Curlet_CUR-010-Q2_BaseColor.png")
    p_orm = os.path.join(OUT_DIR, "T_Curlet_CUR-010-Q2_ORM.png")
    base.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(p_col, "PNG")
    orm.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(p_orm, "PNG")
    print("Saved:", p_col, os.path.getsize(p_col))
    print("Saved:", p_orm, os.path.getsize(p_orm))


def gen_eye_texture():
    E = 1024
    c_top = hex_rgb("#4A2C4D")
    c_bot = hex_rgb("#7C5482")
    im = Image.new("RGB", (E, E), c_top)
    px = im.load()
    for y in range(E):
        t = y / (E - 1)
        col = lerp_rgb(c_top, c_bot, smoothstep(0.32, 0.92, t))
        for x in range(E):
            px[x, y] = col
    d = ImageDraw.Draw(im)
    # Soft warm-mauve lower inner crescent glow
    glow = Image.new("L", (E, E), 0)
    ImageDraw.Draw(glow).ellipse([int(E * 0.24), int(E * 0.58), int(E * 0.78), int(E * 0.96)], fill=255)
    im = composite_tinted(im, glow, "#9B6EA0", opacity=0.55, blur_px=28)
    # Crisp bright white rounded-oval upper-left catchlight
    hl1 = Image.new("L", (E, E), 0)
    ImageDraw.Draw(hl1).ellipse([int(E * 0.22), int(E * 0.16), int(E * 0.50), int(E * 0.44)], fill=255)
    im = composite_tinted(im, hl1, "#FFFFFF", opacity=1.0, blur_px=3)
    # Tiny lower-right secondary pearl catchlight dot
    hl2 = Image.new("L", (E, E), 0)
    ImageDraw.Draw(hl2).ellipse([int(E * 0.60), int(E * 0.58), int(E * 0.74), int(E * 0.72)], fill=255)
    im = composite_tinted(im, hl2, "#F5EEF9", opacity=0.95, blur_px=2)

    p_eye = os.path.join(OUT_DIR, "T_Curlet_CUR-010-Q2_Eye.png")
    im.resize((512, 512), Image.Resampling.LANCZOS).save(p_eye, "PNG")
    print("Saved:", p_eye, os.path.getsize(p_eye))


if __name__ == "__main__":
    os.makedirs(OUT_DIR, exist_ok=True)
    gen_body_and_orm()
    gen_eye_texture()
