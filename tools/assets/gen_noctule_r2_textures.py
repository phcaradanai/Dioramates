"""Generate supersampled R2 textures for Noctule NOC-001..008 (including NOC-008 heterochromatic Signature Eyes)."""
from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "creature" / "materials" / "textures" / "noctule" / "r2"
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


def comp(base, mask, hex_col, op=0.94, blur=2):
    if blur > 0:
        mask = mask.filter(ImageFilter.GaussianBlur(blur))
    if op < 1.0:
        mask = mask.point(lambda a: int(round(a * op)))
    return Image.composite(Image.new("RGB", base.size, hrgb(hex_col)), base, mask)


def dot(d, u, v, rv, rw=1.0):
    cx, cy = u * S, (1 - v) * S
    d.ellipse([cx - rv * ASP * S * rw, cy - rv * S, cx + rv * ASP * S * rw, cy + rv * S], fill=255)


def star4(d, u, v, rv):
    cx, cy = u * S, (1 - v) * S
    rx, ry = rv * ASP * S * 1.15, rv * S * 1.15
    pts = [(cx + math.cos(i * math.pi / 4 - math.pi / 2) * rx * (1 if i % 2 == 0 else 0.36),
            cy + math.sin(i * math.pi / 4 - math.pi / 2) * ry * (1 if i % 2 == 0 else 0.36)) for i in range(8)]
    d.polygon(pts, fill=255)


def make_eye_tex(top_hex: str, bot_hex: str, out_name: str):
    E = 512
    ct, cb = hrgb(top_hex), hrgb(bot_hex)
    img = Image.new("RGB", (E, E))
    px = img.load()
    for y in range(E):
        t = y / (E - 1)
        col = lerp(ct, cb, t ** 1.35)
        for x in range(E):
            px[x, y] = col
    d = ImageDraw.Draw(img)
    # Upper-left primary catchlight oval + lower-right pearl secondary dot
    d.ellipse([int(E * 0.16), int(E * 0.15), int(E * 0.48), int(E * 0.44)], fill=(255, 255, 255))
    d.ellipse([int(E * 0.62), int(E * 0.64), int(E * 0.78), int(E * 0.79)], fill=(246, 250, 255))
    img.save(OUT / out_name)


def save(img, name):
    img.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(OUT / name)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    # Heterochromatic Signature Eyes for NOC-008 Nyxora
    make_eye_tex("#4CA6A4", "#A4F0EC", "T_Noctule_NOC-008_Eye_L.png")
    make_eye_tex("#9868B8", "#ECC6F8", "T_Noctule_NOC-008_Eye_R.png")

    save(vgrad("#B6A6DC", "#C8BCE8", "#D9D0F2"), "T_Noctule_NOC-001-R2_BaseColor.png")

    # 002 Duskie + cream crescent moon near cheek
    b = vgrad("#D6A6B8", "#E5B8C8", "#F2CCD8")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m); dot(d, 0.56, 0.30, 0.056, 1.15)
    m_cut = Image.new("L", (S, S), 0); dot(ImageDraw.Draw(m_cut), 0.548, 0.315, 0.046, 1.1)
    m = Image.fromarray(__import__("numpy").clip(__import__("numpy").array(m) - __import__("numpy").array(m_cut), 0, 255).astype("uint8"), "L")
    save(comp(b, m, "#FFF4DE", 0.94, 2), "T_Noctule_NOC-002-R2_BaseColor.png")

    # 003 Mochibat + latte spots
    b = vgrad("#E4CCA8", "#F0DDC6", "#F8EBDA")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for u, v, r in ((0.44, 0.72, 0.075), (0.62, 0.42, 0.068), (0.24, 0.58, 0.062), (0.78, 0.62, 0.054)):
        dot(d, u, v, r, 1.25)
    save(comp(b, m, "#BFA18D", 0.78, 6), "T_Noctule_NOC-003-R2_BaseColor.png")

    # 004 Mothkin + cream chest tuft
    b = vgrad("#B2C4A0", "#C5D4B6", "#D6E2C8")
    m = Image.new("L", (S, S), 0); dot(ImageDraw.Draw(m), 0.50, 0.22, 0.16, 1.45)
    save(comp(b, m, "#F0E5CB", 0.92, 12), "T_Noctule_NOC-004-R2_BaseColor.png")

    # 005 Vampuff + pink belly heart
    b = vgrad("#7E6696", "#947EAD", "#A894BE")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    dot(d, 0.488, 0.275, 0.036, 1.1); dot(d, 0.512, 0.275, 0.036, 1.1)
    d.polygon([(0.478 * S, 0.735 * S), (0.522 * S, 0.735 * S), (0.50 * S, 0.79 * S)], fill=255)
    save(comp(b, m, "#E4B1BA", 0.94, 2), "T_Noctule_NOC-005-R2_BaseColor.png")

    # 006 Echowing + white 3-arc sonar belly badge
    b = vgrad("#96AEDE", "#AFC3E8", "#C8D6F2")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for r in (0.045, 0.082, 0.118):
        cx, cy = 0.50 * S, 0.78 * S
        rx, ry = r * ASP * S * 1.45, r * S
        d.arc([cx - rx, cy - ry, cx + rx, cy + ry], 210, 330, fill=255, width=16)
    save(comp(b, m, "#FFFFFF", 0.94, 2), "T_Noctule_NOC-006-R2_BaseColor.png")

    # 007 Eclipse + golden crescent ring & stars
    b = vgrad("#464866", "#555875", "#6A6E90")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    dot(d, 0.50, 0.28, 0.072, 1.25)
    m_in = Image.new("L", (S, S), 0); dot(ImageDraw.Draw(m_in), 0.50, 0.28, 0.048, 1.25)
    m = Image.fromarray(__import__("numpy").clip(__import__("numpy").array(m) - __import__("numpy").array(m_in), 0, 255).astype("uint8"), "L")
    star4(d, 0.42, 0.34, 0.032); star4(d, 0.58, 0.34, 0.032)
    save(comp(b, m, "#E5C686", 0.96, 2), "T_Noctule_NOC-007-R2_BaseColor.png")

    # 008 Nyxora: velvet plum + golden 4-point forehead & flank stars
    b = vgrad("#3A3B54", "#464561", "#5E5A82")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    star4(d, 0.50, 0.68, 0.058)
    for is_l in (False, True):
        u0 = 1 - 0.38 if is_l else 0.38
        star4(d, u0, 0.36, 0.042)
        star4(d, u0 - (0.045 if not is_l else -0.045), 0.46, 0.026)
    save(comp(b, m, "#F5DFAA", 0.98, 2), "T_Noctule_NOC-008-R2_BaseColor.png")

    print("DONE NOCTULE R2 TEXTURES")


if __name__ == "__main__":
    main()
