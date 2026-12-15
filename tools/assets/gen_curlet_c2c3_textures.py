"""Generate supersampled R2 textures for Curlet CUR-004..009."""
from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "r2"
S = 2048
FINAL = 1024
ASP = 0.30


def hrgb(h: str):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def lerp(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def vgrad(bot, mid, top):
    cb, cm, ct = hrgb(bot), hrgb(mid), hrgb(top)
    g = Image.new("RGB", (16, 256))
    px = g.load()
    for y in range(256):
        v = 1.0 - y / 255.0
        col = lerp(cb, cm, v / 0.48) if v < 0.48 else lerp(cm, ct, (v - 0.48) / 0.52)
        for x in range(16):
            px[x, y] = col
    return g.resize((S, S), Image.Resampling.BICUBIC).convert("RGB")


def comp(base, mask, hex_col, op=0.92, blur=3):
    if blur > 0:
        mask = mask.filter(ImageFilter.GaussianBlur(blur))
    if op < 1.0:
        mask = mask.point(lambda a: int(round(a * op)))
    return Image.composite(Image.new("RGB", base.size, hrgb(hex_col)), base, mask)


def dot(d, u, v, rv, rw=1.0):
    cx, cy = u * S, (1.0 - v) * S
    rx, ry = rv * ASP * S * rw, rv * S
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)


def draw_star4(d, u, v, rv):
    cx, cy = u * S, (1.0 - v) * S
    rx, ry = rv * ASP * S * 1.15, rv * S * 1.15
    pts = []
    for i in range(8):
        a = i * math.pi / 4.0 - math.pi / 2.0
        r = 1.0 if i % 2 == 0 else 0.36
        pts.append((cx + math.cos(a) * rx * r, cy + math.sin(a) * ry * r))
    d.polygon(pts, fill=255)


def draw_star5(d, u, v, rv):
    cx, cy = u * S, (1.0 - v) * S
    rx, ry = rv * ASP * S * 1.2, rv * S * 1.2
    pts = []
    for i in range(10):
        a = i * math.pi / 5.0 - math.pi / 2.0
        r = 1.0 if i % 2 == 0 else 0.48
        pts.append((cx + math.cos(a) * rx * r, cy + math.sin(a) * ry * r))
    d.polygon(pts, fill=255)


def draw_snowflake(d, u, v, rv):
    cx, cy = u * S, (1.0 - v) * S
    rx, ry = rv * ASP * S * 1.2, rv * S * 1.2
    w = max(6, int(rv * S * 0.14))
    for k in range(6):
        a = k * math.pi / 3.0
        ex, ey = cx + math.cos(a) * rx, cy + math.sin(a) * ry
        d.line([(cx, cy), (ex, ey)], fill=255, width=w)
        bx, by = cx + math.cos(a) * rx * 0.58, cy + math.sin(a) * ry * 0.58
        for sgn in (-1, 1):
            a2 = a + sgn * 0.65
            d.line([(bx, by), (bx + math.cos(a2) * rx * 0.32, by + math.sin(a2) * ry * 0.32)], fill=255, width=max(4, int(w * 0.75)))


def main():
    OUT.mkdir(parents=True, exist_ok=True)

    # CUR-004 Cloverkin: soft mint gradient + crisp 4-leaf clover icon on flanks
    b = vgrad("#B0D6B8", "#C4E2CE", "#D4EBD9")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        u0 = 1.0 - 0.25 if is_l else 0.25
        for du, dv in ((-0.014, 0.032), (0.014, 0.032), (-0.014, -0.020), (0.014, -0.020)):
            dot(d, u0 + du, 0.42 + dv, 0.032, 1.35)
        dot(d, u0, 0.42, 0.014, 1.0)
        d.line([(u0 * S, (1.0 - 0.41) * S), ((u0 + (0.008 if not is_l else -0.008)) * S, (1.0 - 0.33) * S)], fill=255, width=10)
    comp(b, m, "#68A88C", 0.88, 2).resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(OUT / "T_Curlet_CUR-004-R2_BaseColor.png")

    # CUR-005 Bloomie: warm buttercream gradient
    vgrad("#EFC896", "#F8DFAC", "#FFF0C8").resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(OUT / "T_Curlet_CUR-005-R2_BaseColor.png")

    # CUR-006 Frostbud: pale glacier blue + crisp 6-point branched snowflake on flanks
    b = vgrad("#B4D2EA", "#CCE7EF", "#DFF3F8")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        u0 = 1.0 - 0.24 if is_l else 0.24
        draw_snowflake(d, u0, 0.48, 0.115)
        dot(d, u0 + (0.045 if not is_l else -0.045), 0.32, 0.014)
        dot(d, u0 - (0.040 if not is_l else -0.040), 0.66, 0.012)
    comp(b, m, "#FFFFFF", 0.94, 2).resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(OUT / "T_Curlet_CUR-006-R2_BaseColor.png")

    # CUR-007 Sporelet: warm mushroom-cream + soft tan flank spots
    b = vgrad("#DCBEA6", "#EAD8C3", "#F4E7D7")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        for u, v, r in ((0.20, 0.56, 0.036), (0.26, 0.48, 0.026), (0.22, 0.40, 0.020), (0.16, 0.46, 0.022)):
            dot(d, 1.0 - u if is_l else u, v, r, 1.15)
    comp(b, m, "#C99185", 0.55, 4).resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(OUT / "T_Curlet_CUR-007-R2_BaseColor.png")

    # CUR-008 Amberhorn: warm apricot + organic amber flank blotches
    b = vgrad("#DFB98A", "#EBC39A", "#F6D9BA")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        for u, v, rv, rw in ((0.20, 0.54, 0.056, 1.15), (0.27, 0.42, 0.042, 1.2), (0.17, 0.36, 0.030, 1.1)):
            dot(d, 1.0 - u if is_l else u, v, rv, rw)
    comp(b, m, "#CB916C", 0.58, 4).resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(OUT / "T_Curlet_CUR-008-R2_BaseColor.png")

    # CUR-009 Moonpetal: pastel lavender + golden flank stars
    b = vgrad("#C3B3E0", "#D4C9EA", "#E4DCF4")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        u0 = 1.0 - 0.27 if is_l else 0.27
        draw_star5(d, u0, 0.50, 0.068)
        draw_star4(d, u0 - (0.048 if not is_l else -0.048), 0.36, 0.032)
        dot(d, u0 + (0.036 if not is_l else -0.036), 0.64, 0.015)
    comp(b, m, "#F7EAB8", 0.96, 2).resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(OUT / "T_Curlet_CUR-009-R2_BaseColor.png")

    print("DONE CUR-004..009 R2 TEXTURES")


if __name__ == "__main__":
    main()
