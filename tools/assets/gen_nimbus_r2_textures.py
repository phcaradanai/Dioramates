"""Generate supersampled R2 textures for Nimbus NIM-001..008 (5-lobe SDF cumulus base)."""
from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "creature" / "materials" / "textures" / "nimbus" / "r2"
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
    cx, cy = u * S, (1 - v) * S
    d.ellipse([cx - rv * ASP * S * rw, cy - rv * S, cx + rv * ASP * S * rw, cy + rv * S], fill=255)


def star4(d, u, v, rv):
    cx, cy = u * S, (1 - v) * S
    rx, ry = rv * ASP * S * 1.15, rv * S * 1.15
    pts = [(cx + math.cos(i * math.pi / 4 - math.pi / 2) * rx * (1 if i % 2 == 0 else 0.36),
            cy + math.sin(i * math.pi / 4 - math.pi / 2) * ry * (1 if i % 2 == 0 else 0.36)) for i in range(8)]
    d.polygon(pts, fill=255)


def spiral(d, u0, v0, max_r=0.10):
    pts = []
    for i in range(70):
        t = i / 69.0
        a = t * 2.2 * 2 * math.pi
        r = max_r * t
        pts.append(((u0 + math.cos(a) * r * ASP) * S, (1 - (v0 + math.sin(a) * r)) * S))
    d.line(pts, fill=255, width=18)


def wave(d, v0=0.40, amp=0.055, thick=0.045):
    pts = [(i / 64.0 * S, (1 - (v0 + amp * math.sin(i / 64.0 * 4 * math.pi))) * S) for i in range(65)]
    pts += [(i / 64.0 * S, (1 - (v0 + amp * math.sin(i / 64.0 * 4 * math.pi) - thick)) * S) for i in range(64, -1, -1)]
    d.polygon(pts, fill=255)


def save(img, name):
    img.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(OUT / name)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    save(vgrad("#A6CBE7", "#D6EAF5", "#F5F7FA"), "T_Nimbus_NIM-001-R2_BaseColor.png")

    b = vgrad("#A2C0E0", "#C2D9ED", "#E1EEF7")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        for u, v, r in ((0.38, 0.56, 0.028), (0.34, 0.44, 0.022)):
            dot(d, 1 - u if is_l else u, v, r, 0.72)
    save(comp(b, m, "#FFFFFF", 0.90, 2), "T_Nimbus_NIM-002-R2_BaseColor.png")

    save(vgrad("#EAB4AC", "#F4D1BB", "#F9E5D1"), "T_Nimbus_NIM-003-R2_BaseColor.png")

    b = vgrad("#A8D6CA", "#C4E3DA", "#EAF3E9")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    wave(d, 0.42, 0.06, 0.040)
    for is_l in (False, True):
        spiral(d, 1 - 0.25 if is_l else 0.25, 0.46, 0.09)
    save(comp(b, m, "#FFFFFF", 0.88, 3), "T_Nimbus_NIM-004-R2_BaseColor.png")

    b = vgrad("#7E7C98", "#9290A9", "#B7B5CB")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        u0 = 1 - 0.24 if is_l else 0.24
        d.polygon([((u0 - 0.015) * S, 0.42 * S), ((u0 + 0.025) * S, 0.42 * S), ((u0 + 0.005) * S, 0.54 * S), ((u0 + 0.032) * S, 0.54 * S), ((u0 - 0.018) * S, 0.68 * S), ((u0 - 0.004) * S, 0.57 * S), ((u0 - 0.028) * S, 0.57 * S)], fill=255)
    save(comp(b, m, "#EAD69B", 0.96, 2), "T_Nimbus_NIM-005-R2_BaseColor.png")

    b = vgrad("#E7CEA0", "#F8EEDB", "#FFF8EC")
    m = Image.new("L", (S, S), 0); wave(ImageDraw.Draw(m), 0.38, 0.055, 0.048)
    save(comp(b, m, "#FFFDF5", 0.92, 3), "T_Nimbus_NIM-006-R2_BaseColor.png")

    # NIM-007 Rainbowisp: soft pastel rainbow gradient + flank arch
    b = vgrad("#C6C1E9", "#B9DED0", "#E9BCD4")
    m = Image.new("L", (S, S), 0); wave(ImageDraw.Draw(m), 0.40, 0.06, 0.046)
    b = comp(b, m, "#F5DDA5", 0.85, 6)
    m2 = Image.new("L", (S, S), 0); wave(ImageDraw.Draw(m2), 0.34, 0.06, 0.040)
    save(comp(b, m2, "#B9DED0", 0.85, 6), "T_Nimbus_NIM-007-R2_BaseColor.png")

    # NIM-008 Nebuloom: dreamy pastel nebula + golden spiral & 4-point stars
    b = vgrad("#AEDBD9", "#C8C8E8", "#DFC4E8")
    m = Image.new("L", (S, S), 0); d = ImageDraw.Draw(m)
    for is_l in (False, True):
        u0 = 1 - 0.26 if is_l else 0.26
        spiral(d, u0, 0.44, 0.11)
        star4(d, u0 - (0.045 if not is_l else -0.045), 0.56, 0.036)
        star4(d, u0 + (0.050 if not is_l else -0.050), 0.34, 0.028)
    save(comp(b, m, "#F4E7D6", 0.96, 2), "T_Nimbus_NIM-008-R2_BaseColor.png")

    print("DONE NIMBUS R2 TEXTURES")


if __name__ == "__main__":
    main()
