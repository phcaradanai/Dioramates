"""Generate supersampled R2 textures for Grubbin GRU-001..008."""
from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "creature" / "materials" / "textures" / "grubbin" / "r2"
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
    cx, cy = u * S, (1 - v) * S
    d.ellipse([cx - rv * ASP * S * rw, cy - rv * S, cx + rv * ASP * S * rw, cy + rv * S], fill=255)


def spiral(d, u0, v0, turns=2.2, max_r=0.14):
    pts = []
    for i in range(80):
        t = i / 79.0
        a = t * turns * 2 * math.pi
        r = max_r * t
        pts.append(((u0 + math.cos(a) * r * ASP) * S, (1 - (v0 + math.sin(a) * r)) * S))
    d.line(pts, fill=255, width=28)


def wave(d, v0=0.38, amp=0.05, thick=0.044):
    pts = [(i / 64.0 * S, (1 - (v0 + amp * math.sin(i / 64.0 * 4 * math.pi))) * S) for i in range(65)]
    pts += [(i / 64.0 * S, (1 - (v0 + amp * math.sin(i / 64.0 * 4 * math.pi) - thick)) * S) for i in range(64, -1, -1)]
    d.polygon(pts, fill=255)


def diamond(d, u, v, rv):
    cx, cy = u * S, (1 - v) * S
    rx, ry = rv * ASP * S, rv * S
    d.polygon([(cx, cy - ry), (cx + rx, cy), (cx, cy + ry), (cx - rx, cy)], fill=255)


def save(img, name):
    img.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(OUT / name)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    save(vgrad("#E5CFB5", "#F3E5D3", "#FAF0E2"), "T_Grubbin_GRU-001-R2_BaseColor.png")

    b = vgrad("#A98270", "#C3A086", "#D4B49A")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        dot(d, 1 - 0.22 if is_l else 0.22, 0.44, 0.14, 1.25)
    save(comp(b, m, "#EAD8C0", 0.86, 6), "T_Grubbin_GRU-002-R2_BaseColor.png")

    b = vgrad("#B89780", "#DCC5AE", "#EAD8C4")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        for u, v, r in ((0.20, 0.48, 0.056), (0.27, 0.36, 0.036)):
            dot(d, 1 - u if is_l else u, v, r, 1.15)
    save(comp(b, m, "#F4E7D5", 0.88, 5), "T_Grubbin_GRU-003-R2_BaseColor.png")

    b = vgrad("#CFA884", "#E6C7A4", "#F2DAC0")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        spiral(d, 1 - 0.24 if is_l else 0.24, 0.46, 2.3, 0.13)
    save(comp(b, m, "#F8ECDA", 0.90, 3), "T_Grubbin_GRU-004-R2_BaseColor.png")

    b = vgrad("#968BAD", "#B9B1C9", "#CCC4DC")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    wave(d, 0.44, 0.06, 0.050); wave(d, 0.32, 0.04, 0.038)
    save(comp(b, m, "#E6D7F3", 0.88, 4), "T_Grubbin_GRU-005-R2_BaseColor.png")

    b = vgrad("#BA7E6A", "#CF9680", "#DFAC98")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    wave(d, 0.34, 0.045, 0.044)
    for is_l in (False, True):
        diamond(d, 1 - 0.22 if is_l else 0.22, 0.48, 0.048)
        diamond(d, 1 - 0.28 if is_l else 0.28, 0.48, 0.038)
    save(comp(b, m, "#F2E2CC", 0.92, 2), "T_Grubbin_GRU-006-R2_BaseColor.png")

    b = vgrad("#6E9E8C", "#86B9A4", "#A4CEBA")
    m = Image.new("L", (S, S), 0); wave(ImageDraw.Draw(m), 0.36, 0.055, 0.048)
    save(comp(b, m, "#F0E4C9", 0.90, 4), "T_Grubbin_GRU-007-R2_BaseColor.png")

    b = vgrad("#D9A253", "#F1CD87", "#F8DDA4")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    wave(d, 0.38, 0.055, 0.042)
    for is_l in (False, True):
        diamond(d, 1 - 0.24 if is_l else 0.24, 0.48, 0.056)
    save(comp(b, m, "#F7E6C6", 0.92, 3), "T_Grubbin_GRU-008-R2_BaseColor.png")

    print("DONE GRUBBIN R2 TEXTURES")


if __name__ == "__main__":
    main()
