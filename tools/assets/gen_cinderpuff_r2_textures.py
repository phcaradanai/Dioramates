"""Generate supersampled R2 textures for Cinderpuff CIN-001..008."""
from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "creature" / "materials" / "textures" / "cinderpuff" / "r2"
S = 2048
FINAL = 1024
ASP = 0.32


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
        col = lerp(cb, cm, v / 0.45) if v < 0.45 else lerp(cm, ct, (v - 0.45) / 0.55)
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


def wave(d, v0=0.34, amp=0.048, thick=0.044):
    pts = [(i / 64.0 * S, (1 - (v0 + amp * math.sin(i / 64.0 * 4 * math.pi))) * S) for i in range(65)]
    pts += [(i / 64.0 * S, (1 - (v0 + amp * math.sin(i / 64.0 * 4 * math.pi) - thick)) * S) for i in range(64, -1, -1)]
    d.polygon(pts, fill=255)


def diamond(d, u, v, rv):
    cx, cy = u * S, (1 - v) * S
    rx, ry = rv * ASP * S * 0.9, rv * S
    d.polygon([(cx, cy - ry), (cx + rx, cy), (cx, cy + ry), (cx - rx, cy)], fill=255)


def save(img, name):
    img.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(OUT / name)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    save(vgrad("#F4B49A", "#F9D6A5", "#FFF0DC"), "T_Cinderpuff_CIN-001-R2_BaseColor.png")

    b = vgrad("#F8E5C7", "#E9C39C", "#C99872")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        for u, v, r in ((0.22, 0.44, 0.024), (0.28, 0.36, 0.018), (0.18, 0.38, 0.016)):
            dot(d, 1 - u if is_l else u, v, r, 1.1)
    save(comp(b, m, "#FFF4DC", 0.85, 3), "T_Cinderpuff_CIN-002-R2_BaseColor.png")

    b = vgrad("#D1C8CE", "#A5A3AE", "#777783")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        for u, v, r in ((0.22, 0.44, 0.026), (0.28, 0.35, 0.018)):
            dot(d, 1 - u if is_l else u, v, r, 1.15)
    save(comp(b, m, "#E5E0E6", 0.82, 3), "T_Cinderpuff_CIN-003-R2_BaseColor.png")

    b = vgrad("#D99D8B", "#C8897A", "#B77973")
    m = Image.new("L", (S, S), 0); wave(ImageDraw.Draw(m), 0.33, 0.048, 0.055)
    save(comp(b, m, "#F8DEBC", 0.92, 4), "T_Cinderpuff_CIN-004-R2_BaseColor.png")

    b = vgrad("#E8B56B", "#F4D58C", "#FFF0C8")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        for u, v, r in ((0.22, 0.46, 0.044), (0.28, 0.36, 0.028)):
            dot(d, 1 - u if is_l else u, v, r, 1.2)
    save(comp(b, m, "#FFF6DA", 0.88, 3), "T_Cinderpuff_CIN-005-R2_BaseColor.png")

    b = vgrad("#B5C8ED", "#C8D6F0", "#E9F5FF")
    m = Image.new("L", (S, S), 0); wave(ImageDraw.Draw(m), 0.36, 0.055, 0.048)
    save(comp(b, m, "#E9F5FF", 0.92, 4), "T_Cinderpuff_CIN-006-R2_BaseColor.png")

    b = vgrad("#595563", "#70687B", "#81788F")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m); wave(d, 0.35, 0.050, 0.040)
    for is_l in (False, True):
        diamond(d, 1 - 0.24 if is_l else 0.24, 0.50, 0.050)
    save(comp(b, m, "#C89179", 0.92, 3), "T_Cinderpuff_CIN-007-R2_BaseColor.png")

    b = vgrad("#F6D5C1", "#FFF0D5", "#E5DDF2")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        diamond(d, 1 - 0.24 if is_l else 0.24, 0.44, 0.058)
        diamond(d, 1 - 0.17 if is_l else 0.17, 0.34, 0.028)
    save(comp(b, m, "#FFFBE8", 0.96, 3), "T_Cinderpuff_CIN-008-R2_BaseColor.png")

    print("DONE CINDERPUFF R2 TEXTURES")


if __name__ == "__main__":
    main()
