"""Compose cross-family showcase boards for the completed A01-R / A02-R recovery."""
from __future__ import annotations

import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
VAR_REC = ROOT / "assets" / "creature" / "variants-recovery"
OUT_DIR = ROOT / "assets" / "creature" / "collection-boards-recovery"

FOUNDATIONS = [
    ("CUR-001", "curlet", "Curlet", "KEEP (Quad rev)"),
    ("PIP-001", "pipkin", "Pipkin", "REFINE"),
    ("PUD-001", "puddlim", "Puddlim", "REFINE"),
    ("CIN-001", "cinderpuff", "Cinderpuff", "REBUILD"),
    ("NIM-001", "nimbus", "Nimbus", "REBUILD"),
    ("NOC-001", "noctule", "Noctule", "REFINE"),
    ("GRU-001", "grubbin", "Grubbin", "REFINE"),
]

LEGENDARIES = [
    ("CUR-010", "curlet", "Aurorabloom"),
    ("PIP-009", "pipkin", "Celestip"),
    ("PUD-009", "puddlim", "Pearlescent"),
    ("CIN-008", "cinderpuff", "Solstice"),
    ("NIM-008", "nimbus", "Nebuloom"),
    ("NOC-008", "noctule", "Nyxora"),
    ("GRU-008", "grubbin", "Royal Amber"),
]


def load_font(size: int, bold: bool = False):
    cands = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for c in cands:
        if Path(c).exists():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def fit_box(path: Path, tw: int, th: int, bg=(251, 245, 238)) -> Image.Image:
    im = Image.open(path).convert("RGB")
    scale = min(tw / im.width, th / im.height)
    nw, nh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    c = Image.new("RGB", (tw, th), bg)
    c.paste(im, ((tw - nw) // 2, (th - nh) // 2))
    return c


def find_meta(fam: str, vid: str) -> dict:
    for p in (VAR_REC / fam).glob(f"{vid}-*/build-meta.json"):
        return json.loads(p.read_text(encoding="utf-8"))
    raise FileNotFoundError(f"{fam} {vid}")


def compose_lineup():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    W, H = 2240, 560
    c = Image.new("RGB", (W, H), (249, 245, 239))
    d = ImageDraw.Draw(c)
    d.text((48, 30), "DIORAMATES · SEVEN RECOVERED BODY FOUNDATIONS (A01-R)", fill=(58, 44, 42), font=load_font(30, True))
    d.text((48, 72), "Exact SDF polynomial smooth-union quad bodies · Denoised Cycles (Khronos PBR Neutral) · Metric scale <= 100 cm · All provisional", fill=(112, 96, 94), font=load_font(16))

    cw, gap, x0, y0 = 286, 20, 48, 126
    for i, (vid, fam, label, status) in enumerate(FOUNDATIONS):
        m = find_meta(fam, vid)
        x = x0 + i * (cw + gap)
        d.rounded_rectangle([x, y0, x + cw, y0 + 390], radius=14, fill=(255, 253, 250), outline=(224, 216, 206), width=2)
        c.paste(fit_box(Path(m["preview_34"]), cw - 20, 260), (x + 10, y0 + 10))
        d.text((x + 14, y0 + 282), label, fill=(58, 44, 42), font=load_font(20, True))
        d.text((x + 14, y0 + 312), status, fill=(84, 122, 92) if "KEEP" in status else ((184, 68, 68) if "REBUILD" in status else (194, 134, 40)), font=load_font(13, True))
        dm = m["dimensions"]
        d.text((x + 14, y0 + 340), f"{dm['width_x_cm']:.1f}×{dm['depth_y_cm']:.1f}×{dm['height_z_cm']:.1f} cm", fill=(116, 104, 100), font=load_font(13))
        d.text((x + 14, y0 + 362), f"{m['total_tris']:,} tris · 0 GLB err", fill=(132, 120, 116), font=load_font(12))

    out = OUT_DIR / "seven-family-recovery-lineup.png"
    c.save(out)
    print("WROTE", out)


def compose_rarity_showcase():
    W, H = 2240, 820
    c = Image.new("RGB", (W, H), (249, 245, 239))
    d = ImageDraw.Draw(c)
    d.text((48, 30), "DIORAMATES · CROSS-FAMILY COMMON vs. LEGENDARY SHOWCASE (A02-R)", fill=(58, 44, 42), font=load_font(30, True))
    d.text((48, 72), "Top row: Common bases (equal modeling & finish care)  ·  Bottom row: Seven Legendary showpieces (anatomy, patterns & special finishes)", fill=(112, 96, 94), font=load_font(16))

    cw, gap, x0 = 286, 20, 48
    for row_idx, (row_title, items, y0) in enumerate((
        ("COMMON BASES", FOUNDATIONS, 132),
        ("LEGENDARY SHOWPIECES", [(a, b, c_, "LEGENDARY") for a, b, c_ in LEGENDARIES], 468),
    )):
        d.text((x0, y0 - 24), row_title, fill=(92, 78, 76), font=load_font(14, True))
        for i, (vid, fam, label, _st) in enumerate(items):
            m = find_meta(fam, vid)
            x = x0 + i * (cw + gap)
            d.rounded_rectangle([x, y0, x + cw, y0 + 295], radius=14, fill=(255, 253, 250), outline=(224, 216, 206), width=2)
            c.paste(fit_box(Path(m["preview_34"]), cw - 20, 224), (x + 10, y0 + 10))
            d.text((x + 14, y0 + 242), f"{vid} · {label}", fill=(58, 44, 42), font=load_font(15, True))
            d.text((x + 14, y0 + 266), f"{m['finish']} · {m['total_tris']:,} tris", fill=(120, 108, 104), font=load_font(12))

    out = OUT_DIR / "a02-recovery-rarity-showcase.png"
    c.save(out)
    print("WROTE", out)


if __name__ == "__main__":
    compose_lineup()
    compose_rarity_showcase()
