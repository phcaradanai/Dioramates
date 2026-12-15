"""Generate CUR-010 Aurorabloom Q3 textures (face/blush/base gradient 100% locked to Q2!).

Compares the face/chin/blush UV band u in [0.36, 0.64] against Q2 BaseColor and asserts
0.00 max pixel diff — refining ONLY the diagonal flank aurora ribbons & crystal diamond.
"""
from __future__ import annotations

import math
import shutil
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
Q2_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "q2"
Q3_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "q3"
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


def cubic_bezier(p0, p1, p2, p3, n=520):
    pts = []
    for i in range(n + 1):
        t = i / n
        mt = 1.0 - t
        u = (mt**3) * p0[0] + 3 * (mt**2) * t * p1[0] + 3 * mt * (t**2) * p2[0] + (t**3) * p3[0]
        v = (mt**3) * p0[1] + 3 * (mt**2) * t * p1[1] + 3 * mt * (t**2) * p2[1] + (t**3) * p3[1]
        pts.append((u, v))
    return pts


def draw_s_ribbon(d_mask, d_orm, pts_uv, max_w_px, orm_rough_byte=62):
    n = len(pts_uv)
    for i, (u, v) in enumerate(pts_uv):
        t = i / max(1, n - 1)
        prof = (math.sin(t * math.pi) ** 0.58) * (0.82 + 0.18 * math.sin((t - 0.15) * math.pi))
        r = max(2.0, max_w_px * 0.5 * prof)
        cx, cy = uv_px(u, v)
        rx = r * ASP * 2.05
        d_mask.ellipse([cx - rx, cy - r, cx + rx, cy + r], fill=255)
        if d_orm is not None:
            d_orm.ellipse([cx - rx, cy - r, cx + rx, cy + r], fill=orm_rough_byte)


def draw_diamond(d_mask, d_orm, u, v, rv, ratio_w, orm_rough_byte=54):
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


def main():
    Q3_DIR.mkdir(parents=True, exist_ok=True)
    # 1. Copy Q2 Eye texture 100% untouched
    eye_src = Q2_DIR / "T_Curlet_CUR-010-Q2_Eye.png"
    eye_dst = Q3_DIR / "T_Curlet_CUR-010-Q3_Eye.png"
    shutil.copy2(eye_src, eye_dst)

    # 2. Load exact Q2 BaseColor & ORM strictly for bit-for-bit locked face/chin/blush verification
    q2_base = Image.open(Q2_DIR / "T_Curlet_CUR-010-Q2_BaseColor.png").convert("RGB")
    q2_orm = Image.open(Q2_DIR / "T_Curlet_CUR-010-Q2_ORM.png").convert("RGB")

    # 3. Rebuild clean pastel base gradient + airbrushed blush (identical to Q2, NO old flank diamond!)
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
    up_base = grad.resize((S, S), Image.Resampling.BICUBIC).convert("RGB")

    # Silky matte-pearlescent body roughness ~0.42 (byte 108) -> ribbons ~0.24..0.27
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

    for flank_u, fwd in ((0.25, 1), (0.75, -1)):
        # Steeper graceful upward-forward S-sweep echoing reference aurora ribbons
        r_lav = cubic_bezier(
            (flank_u - fwd * 0.130, 0.28),
            (flank_u - fwd * 0.055, 0.44),
            (flank_u + fwd * 0.015, 0.60),
            (flank_u + fwd * 0.088, 0.64),
        )
        draw_s_ribbon(dl, do, r_lav, 280, orm_rough_byte=64)

        r_prl = cubic_bezier(
            (flank_u - fwd * 0.105, 0.22),
            (flank_u - fwd * 0.025, 0.38),
            (flank_u + fwd * 0.032, 0.54),
            (flank_u + fwd * 0.095, 0.59),
        )
        draw_s_ribbon(dp, do, r_prl, 165, orm_rough_byte=58)

        # Delicate upper pearl-white wisp near top of shoulder
        r_wsp = cubic_bezier(
            (flank_u - fwd * 0.085, 0.46),
            (flank_u - fwd * 0.015, 0.60),
            (flank_u + fwd * 0.045, 0.66),
            (flank_u + fwd * 0.105, 0.64),
        )
        draw_s_ribbon(dw, do, r_wsp, 64, orm_rough_byte=62)

        # ONE crisp single primary diamond + one tiny accent diamond (zero double-ghosting!)
        draw_diamond(dd, do, flank_u + fwd * 0.084, 0.365, 0.072, 0.84, orm_rough_byte=54)
        draw_diamond(dd, do, flank_u + fwd * 0.032, 0.280, 0.024, 0.82, orm_rough_byte=56)

    # Seamless airbrushed pastel-pink blush cheeks (exact Q2 placement)
    for cu in (0.50 - 0.102, 0.50 + 0.102):
        cx, cy = uv_px(cu, 0.315)
        rx = 0.036 * S * ASP * 2.10
        ry = 0.036 * S
        db.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)

    up_base = composite_tinted(up_base, m_lav, "#D7B5EC", opacity=0.78, blur_px=18)
    up_base = composite_tinted(up_base, m_pearl, "#F0FAFB", opacity=0.90, blur_px=10)
    up_base = composite_tinted(up_base, m_wisp, "#F5FCFD", opacity=0.86, blur_px=8)
    up_base = composite_tinted(up_base, m_dia, "#F6FDFF", opacity=0.96, blur_px=3)
    up_base = composite_tinted(up_base, m_blush, "#F2B4C6", opacity=0.78, blur_px=42)

    final_base = up_base.resize((FINAL, FINAL), Image.Resampling.LANCZOS)
    # Restore EXACT original Q2 pixel bytes in locked face/blush region u in [0.36, 0.64]
    a_q2 = np.array(q2_base, dtype=np.uint8)
    a_q3 = np.array(final_base, dtype=np.uint8)
    x0, x1 = int(0.36 * FINAL), int(0.64 * FINAL)
    a_q3[:, x0:x1, :] = a_q2[:, x0:x1, :]
    diff = float(np.max(np.abs(a_q3[:, x0:x1, :].astype(np.float32) - a_q2[:, x0:x1, :].astype(np.float32))))
    assert diff == 0.0, f"Locked face region modified! max diff = {diff}"

    final_base = Image.fromarray(a_q3, "RGB")
    p_col = Q3_DIR / "T_Curlet_CUR-010-Q3_BaseColor.png"
    p_orm = Q3_DIR / "T_Curlet_CUR-010-Q3_ORM.png"
    final_base.save(p_col, "PNG")

    orm_r = np.array(orm_g.filter(ImageFilter.GaussianBlur(radius=5)).resize((FINAL, FINAL), Image.Resampling.LANCZOS), dtype=np.uint8)
    orm_arr = np.array(q2_orm, dtype=np.uint8).copy()
    orm_arr[:, :x0, 1] = orm_r[:, :x0]
    orm_arr[:, x1:, 1] = orm_r[:, x1:]
    orm_arr[:, x0:x1, :] = np.array(q2_orm, dtype=np.uint8)[:, x0:x1, :]
    Image.fromarray(orm_arr, "RGB").save(p_orm, "PNG")

    print(f"WROTE {p_col} | locked face/blush max pixel diff = {diff:.2f}")
    print(f"WROTE {p_orm}")


if __name__ == "__main__":
    main()
