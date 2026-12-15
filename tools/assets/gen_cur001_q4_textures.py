"""Generate CUR-001 Original Curlet Q4 textures on Aurorabloom Q4's inherited UV layout.

Outputs under assets/creature/materials/textures/curlet/cur001-q4/:
  - T_Curlet_CUR-001-Q4_BaseColor.png (2048x2048 sRGB, supersampled at 4096x4096)
  - T_Curlet_CUR-001-Q4_ORM.png (2048x2048 Non-Color)
  - T_Curlet_CUR-001-Q4_Eye.png (exact SHA-256 copy of Signature Eye texture)
"""
from __future__ import annotations

import math
import shutil
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
Q2_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "q2"
OUT_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "cur001-q4"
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


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(Q2_DIR / "T_Curlet_CUR-010-Q2_Eye.png", OUT_DIR / "T_Curlet_CUR-001-Q4_Eye.png")

    # Authoritative CUR-001 creamy apricot-peach palette (#F3C5A5 primary)
    c_bot = hex_rgb("#E4AE8E")
    c_chin = hex_rgb("#F5C9AA")
    c_mid = hex_rgb("#F3C5A5")
    c_top = hex_rgb("#F9D8BF")

    gw, gh = 256, 256
    grad = Image.new("RGB", (gw, gh))
    px = grad.load()
    for y in range(gh):
        v = 1.0 - y / (gh - 1)
        for x in range(gw):
            u = x / gw
            front_w = 0.5 + 0.5 * math.cos((u - 0.5) * 2.0 * math.pi)
            chin_lift = 0.085 * (front_w ** 1.8) * (1.0 - smoothstep(0.38, 0.82, v))
            vv = v - chin_lift
            bot_col = lerp_rgb(c_bot, c_chin, front_w)
            if vv < 0.36:
                col = lerp_rgb(bot_col, c_mid, smoothstep(0.04, 0.36, vv))
            else:
                col = lerp_rgb(c_mid, c_top, smoothstep(0.36, 0.94, vv))
            px[x, y] = col
    up_base = grad.resize((S, S), Image.Resampling.BICUBIC).convert("RGB")

    # Seamless airbrushed rosy-coral blush cheeks at exact inherited Q2 face UV coordinates
    m_blush = Image.new("L", (S, S), 0)
    db = ImageDraw.Draw(m_blush)
    for cu in (0.50 - 0.102, 0.50 + 0.102):
        cx, cy = uv_px(cu, 0.315)
        rx = 0.036 * S * ASP * 2.10
        ry = 0.036 * S
        db.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
    m_blush = m_blush.filter(ImageFilter.GaussianBlur(radius=42)).point(lambda a: int(round(a * 0.84)))
    up_base = Image.composite(Image.new("RGB", up_base.size, hex_rgb("#EB9894")), up_base, m_blush)

    p_col = OUT_DIR / "T_Curlet_CUR-001-Q4_BaseColor.png"
    up_base.resize((FINAL, FINAL), Image.Resampling.LANCZOS).save(p_col, "PNG")

    # Non-Color ORM: R=255 (AO 1.0), G=~152 (soft matte-satin vinyl 0.58-0.61), B=0 (dielectric)
    rng = np.random.default_rng(20261214)
    rough = np.clip(152.0 + rng.normal(0.0, 2.2, (FINAL, FINAL)), 144, 160).astype(np.uint8)
    orm = np.zeros((FINAL, FINAL, 3), dtype=np.uint8)
    orm[:, :, 0] = 255
    orm[:, :, 1] = rough
    p_orm = OUT_DIR / "T_Curlet_CUR-001-Q4_ORM.png"
    Image.fromarray(orm, "RGB").save(p_orm, "PNG")

    print("WROTE", p_col)
    print("WROTE", p_orm)


if __name__ == "__main__":
    main()
