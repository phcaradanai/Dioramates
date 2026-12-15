"""Generate supersampled R2 textures for Puddlim PUD-001..009."""
from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "creature" / "materials" / "textures" / "puddlim" / "r2"
S = 2048
FINAL = 1024
ASP = 0.34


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
        col = lerp(cb, cm, v / 0.44) if v < 0.44 else lerp(cm, ct, (v - 0.44) / 0.56)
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


def wave_band(d, v_base=0.32, amp=0.055, thick=0.045):
    pts = []
    for i in range(65):
        u = i / 64.0
        v = v_base + amp * math.sin(u * 4 * math.pi)
        pts.append((u * S, (1.0 - v) * S))
    for i in range(64, -1, -1):
        u = i / 64.0
        v = v_base + amp * math.sin(u * 4 * math.pi) - thick
        pts.append((u * S, (1.0 - v) * S))
    d.polygon(pts, fill=255)


def belly_wave(d, v_base=0.28, amp=0.045):
    pts = [(0, S)]
    for i in range(65):
        u = i / 64.0
        v = v_base + amp * math.cos((u - 0.5) * 4 * math.pi)
        pts.append((u * S, (1.0 - v) * S))
    pts.append((S, S))
    d.polygon(pts, fill=255)


def save(img, name):
    img.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(OUT / name)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    # 001 Original Puddlim
    save(vgrad("#9AD4DE", "#B5DFE6", "#D2EEF2"), "T_Puddlim_PUD-001-R2_BaseColor.png")

    # 002 Pebble
    b = vgrad("#C2BBB0", "#D5D0C7", "#E4DFD8")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        for u, v, r in ((0.22, 0.58, 0.055), (0.28, 0.48, 0.036), (0.18, 0.44, 0.030)):
            dot(d, 1 - u if is_l else u, v, r, 1.3)
    save(comp(b, m, "#9FA1A6", 0.72, 4), "T_Puddlim_PUD-002-R2_BaseColor.png")

    # 003 Lilypad
    b = vgrad("#A6C898", "#BCD8AE", "#CEE4C2")
    m = Image.new("L", (S, S), 0); belly_wave(ImageDraw.Draw(m), 0.28, 0.035)
    b = comp(b, m, "#E5F0D6", 0.90, 14)
    m2 = Image.new("L", (S, S), 0); d2 = ImageDraw.Draw(m2)
    for is_l in (False, True):
        for u, v, r in ((0.21, 0.58, 0.052), (0.27, 0.49, 0.032)):
            dot(d2, 1 - u if is_l else u, v, r, 1.25)
    save(comp(b, m2, "#87B59A", 0.72, 4), "T_Puddlim_PUD-003-R2_BaseColor.png")

    # 004 Axolumi
    b = vgrad("#E5B2C2", "#F1C9D5", "#F8DCE4")
    m = Image.new("L", (S, S), 0); belly_wave(ImageDraw.Draw(m), 0.29, 0.042)
    save(comp(b, m, "#FFF0E9", 0.90, 14), "T_Puddlim_PUD-004-R2_BaseColor.png")

    # 005 Blue Lagoon
    b = vgrad("#72BFC0", "#90D5D2", "#AEDFD8")
    m = Image.new("L", (S, S), 0); belly_wave(ImageDraw.Draw(m), 0.28, 0.040)
    b = comp(b, m, "#DDF3ED", 0.92, 10)
    m2 = Image.new("L", (S, S), 0); wave_band(ImageDraw.Draw(m2), 0.46, 0.06, 0.048)
    save(comp(b, m2, "#F2FCFC", 0.85, 4), "T_Puddlim_PUD-005-R2_BaseColor.png")

    # 006 Coralfin
    b = vgrad("#E5A694", "#F1BEAD", "#F8D2C4")
    m = Image.new("L", (S, S), 0); belly_wave(ImageDraw.Draw(m), 0.27, 0.038)
    b = comp(b, m, "#FFF0DB", 0.88, 12)
    m2 = Image.new("L", (S, S), 0); wave_band(ImageDraw.Draw(m2), 0.48, 0.055, 0.040)
    save(comp(b, m2, "#FFF2E2", 0.80, 4), "T_Puddlim_PUD-006-R2_BaseColor.png")

    # 007 Jellydrop
    b = vgrad("#B5BCE4", "#D1D8EF", "#E2E6F8")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        for u, v, r in ((0.22, 0.56, 0.032), (0.27, 0.44, 0.024)):
            dot(d, 1 - u if is_l else u, v, r, 0.85)
    save(comp(b, m, "#FFFFFF", 0.88, 3), "T_Puddlim_PUD-007-R2_BaseColor.png")

    # 008 Tidehorn
    b = vgrad("#82BEBA", "#A4D3CB", "#C2E4DC")
    m = Image.new("L", (S, S), 0); belly_wave(ImageDraw.Draw(m), 0.30, 0.040)
    b = comp(b, m, "#F2E8D2", 0.92, 10)
    m2 = Image.new("L", (S, S), 0); wave_band(ImageDraw.Draw(m2), 0.49, 0.062, 0.046)
    save(comp(b, m2, "#FAF6EE", 0.86, 4), "T_Puddlim_PUD-008-R2_BaseColor.png")

    # 009 Pearlescent: mint -> sky -> lavender pearl gradient + flowing pearl waves
    b = vgrad("#D7C8EB", "#B6DED8", "#E7EEF2")
    m = Image.new("L", (S, S), 0); wave_band(ImageDraw.Draw(m), 0.46, 0.065, 0.052)
    b = comp(b, m, "#F8FDFF", 0.88, 5)
    m2 = Image.new("L", (S, S), 0); wave_band(ImageDraw.Draw(m2), 0.34, 0.045, 0.036)
    save(comp(b, m2, "#E4D4F8", 0.72, 6), "T_Puddlim_PUD-009-R2_BaseColor.png")

    print("DONE PUDDLIM R2 TEXTURES")


if __name__ == "__main__":
    main()
