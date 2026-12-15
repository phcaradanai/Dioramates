"""Generate supersampled R2 textures for Pipkin PIP-001..009."""
from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "creature" / "materials" / "textures" / "pipkin" / "r2"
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
        col = lerp(cb, cm, v / 0.46) if v < 0.46 else lerp(cm, ct, (v - 0.46) / 0.54)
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


def belly_oval(d, v_c=0.30, rv=0.22, rw=1.18):
    dot(d, 0.5, v_c, rv, rw)


def star5(d, u, v, rv):
    cx, cy = u * S, (1.0 - v) * S
    rx, ry = rv * ASP * S * 1.2, rv * S * 1.2
    pts = [(cx + math.cos(i * math.pi / 5 - math.pi / 2) * rx * (1 if i % 2 == 0 else 0.46),
            cy + math.sin(i * math.pi / 5 - math.pi / 2) * ry * (1 if i % 2 == 0 else 0.46)) for i in range(10)]
    d.polygon(pts, fill=255)


def snowflake(d, u, v, rv):
    cx, cy = u * S, (1.0 - v) * S
    rx, ry = rv * ASP * S * 1.2, rv * S * 1.2
    w = max(5, int(rv * S * 0.14))
    for k in range(6):
        a = k * math.pi / 3
        d.line([(cx, cy), (cx + math.cos(a) * rx, cy + math.sin(a) * ry)], fill=255, width=w)
        bx, by = cx + math.cos(a) * rx * 0.58, cy + math.sin(a) * ry * 0.58
        for sgn in (-1, 1):
            a2 = a + sgn * 0.65
            d.line([(bx, by), (bx + math.cos(a2) * rx * 0.30, by + math.sin(a2) * ry * 0.30)], fill=255, width=max(3, int(w * 0.72)))


def flower5(d, u, v, rv):
    for k in range(5):
        a = k * 2 * math.pi / 5
        dot(d, u + math.cos(a) * rv * 0.24, v + math.sin(a) * rv * 0.62, rv * 0.46, 1.1)


def hex_cell(d, u, v, rv):
    cx, cy = u * S, (1.0 - v) * S
    rx, ry = rv * ASP * S * 1.2, rv * S
    pts = [(cx + math.cos(k * math.pi / 3) * rx, cy + math.sin(k * math.pi / 3) * ry) for k in range(6)]
    d.polygon(pts, fill=255)


def save(img, name):
    img.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(OUT / name)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    # 001 Pipkin
    b = vgrad("#E5CAAE", "#EEDAC5", "#F7E9DA")
    m = Image.new("L", (S, S), 0); belly_oval(ImageDraw.Draw(m), 0.26, 0.24, 1.30)
    save(comp(b, m, "#FFF5EA", 0.90, 26), "T_Pipkin_PIP-001-R2_BaseColor.png")

    # 002 Coco
    b = vgrad("#A67D62", "#BC947C", "#CCAA94")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m); dot(d, 0.56, 0.30, 0.28, 1.25)
    b = comp(b, m, "#F1DCC6", 0.92, 22)
    m2 = Image.new("L", (S, S), 0); d2 = ImageDraw.Draw(m2); dot(d2, 0.22, 0.52, 0.14, 1.2); dot(d2, 0.78, 0.36, 0.10, 1.1)
    save(comp(b, m2, "#926C5D", 0.65, 16), "T_Pipkin_PIP-002-R2_BaseColor.png")

    # 003 Peachlop
    b = vgrad("#E8AD91", "#F4C5B5", "#FBD8CC")
    m = Image.new("L", (S, S), 0); belly_oval(ImageDraw.Draw(m), 0.28, 0.24, 1.26)
    save(comp(b, m, "#FFF0DE", 0.90, 24), "T_Pipkin_PIP-003-R2_BaseColor.png")

    # 004 Mossbun
    b = vgrad("#A6BC8C", "#C5D6AD", "#D4E3BE")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        for u, v, r in ((0.20, 0.36, 0.14), (0.28, 0.28, 0.10)):
            dot(d, 1 - u if is_l else u, v, r, 1.25)
    b = comp(b, m, "#8EA77A", 0.75, 16)
    m2 = Image.new("L", (S, S), 0); belly_oval(ImageDraw.Draw(m2), 0.24, 0.22, 1.20)
    save(comp(b, m2, "#F0E7CE", 0.88, 22), "T_Pipkin_PIP-004-R2_BaseColor.png")

    # 005 Petalop
    b = vgrad("#DFAECE", "#E8C5D9", "#F2DAEA")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m); flower5(d, 0.50, 0.27, 0.068)
    b = comp(b, m, "#CB96B7", 0.85, 3)
    m2 = Image.new("L", (S, S), 0); dot(ImageDraw.Draw(m2), 0.50, 0.27, 0.025)
    save(comp(b, m2, "#FFF0E0", 0.95, 2), "T_Pipkin_PIP-005-R2_BaseColor.png")

    # 006 Snowdrop
    b = vgrad("#D0DDEE", "#E8F1F5", "#F4FAFC")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        snowflake(d, 1 - 0.24 if is_l else 0.24, 0.44, 0.115)
    save(comp(b, m, "#8EB8E0", 0.82, 2), "T_Pipkin_PIP-006-R2_BaseColor.png")

    # 007 Honeyhop
    b = vgrad("#E5BE78", "#F3D397", "#FCE5B8")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        for du, dv in ((0, 0), (0.036, 0.055), (-0.034, 0.060), (0.002, -0.065)):
            u = 0.24 + du
            hex_cell(d, 1 - u if is_l else u, 0.42 + dv, 0.032)
    save(comp(b, m, "#D7AA65", 0.78, 2), "T_Pipkin_PIP-007-R2_BaseColor.png")

    # 008 Dreamlop
    b = vgrad("#B0A2DA", "#C8BCE7", "#DDD4F4")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        u0 = 1 - 0.25 if is_l else 0.25
        star5(d, u0, 0.42, 0.066)
        dot(d, u0 + (0.045 if not is_l else -0.045), 0.56, 0.015)
        dot(d, u0 - (0.042 if not is_l else -0.042), 0.30, 0.014)
    save(comp(b, m, "#FFF0CD", 0.94, 2), "T_Pipkin_PIP-008-R2_BaseColor.png")

    # 009 Celestip: soft rainbow-pastel aurora gradient + golden stars + belly blossom
    b = vgrad("#DCC6F0", "#E4EAF5", "#CBEAE4")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        star5(d, 1 - 0.25 if is_l else 0.25, 0.44, 0.066)
    b = comp(b, m, "#F5DDA5", 0.94, 2)
    m2 = Image.new("L", (S, S), 0); flower5(ImageDraw.Draw(m2), 0.50, 0.26, 0.065)
    b = comp(b, m2, "#C9ACE8", 0.85, 3)
    m3 = Image.new("L", (S, S), 0); dot(ImageDraw.Draw(m3), 0.50, 0.26, 0.022)
    save(comp(b, m3, "#FFF6DA", 0.96, 2), "T_Pipkin_PIP-009-R2_BaseColor.png")

    print("DONE PIPKIN R2 TEXTURES")


if __name__ == "__main__":
    main()
