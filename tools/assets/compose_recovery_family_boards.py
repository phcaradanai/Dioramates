"""Reusable family recovery board composer.

For a given family (<family>), produces:
  1. assets/creature/collection-boards-recovery/<family>/<family>-recovery-board-3d.png
  2. assets/creature/collection-boards-recovery/<family>/<family>-recovery-comparison.png
     (Top: User Reference | Middle: Old A02 Baseline | Bottom: New Recovered 3D)
  3. assets/creature/collection-boards-recovery/<family>/<family>-blind-rarity-and-readability.png
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / "assets" / "creature" / "collection-boards" / "a02-reference-manifest.json"
VAR_REC = ROOT / "assets" / "creature" / "variants-recovery"
BOARDS_OLD = ROOT / "assets" / "creature" / "collection-boards"
BOARDS_REC = ROOT / "assets" / "creature" / "collection-boards-recovery"

RARITY_COLORS = {
    "common": (146, 142, 138),
    "uncommon": (122, 174, 72),
    "rare": (86, 162, 224),
    "epic": (166, 112, 212),
    "legendary": (232, 184, 62),
}

REF_MAP = {
    "curlet": ROOT / "assets/references/mons/Curlet/Curlet Botanical Collection Catalog.png",
    "pipkin": ROOT / "assets/references/mons/Pipkin/Pastel Pipkin Collection Catalog.png",
    "puddlim": ROOT / "assets/references/mons/Puddlim/Puddlim Collection Creature Sheet.png",
    "cinderpuff": ROOT / "assets/references/mons/Cinderpuff/Cinderpuff Collection Character Catalog.png",
    "nimbus": ROOT / "assets/references/mons/Nimbus/Nimbus Collection Mascot Catalog.png",
    "noctule": ROOT / "assets/references/mons/Noctule/Noctule Collection Creature Catalog.png",
    "grubbin": ROOT / "assets/references/mons/Grubbin/Grubbin Collection Catalog Poster.png",
}


def load_font(size: int, bold: bool = False):
    cands = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for c in cands:
        if Path(c).exists():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def fit_box(path: Path, tw: int, th: int, bg=(250, 245, 238)) -> Image.Image:
    im = Image.open(path).convert("RGB")
    scale = min(tw / im.width, th / im.height)
    nw, nh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    c = Image.new("RGB", (tw, th), bg)
    c.paste(im, ((tw - nw) // 2, (th - nh) // 2))
    return c


def crop_by_height(path: Path, target_h: int) -> Image.Image:
    im = Image.open(path).convert("RGB")
    arr = np.array(im, dtype=np.float32)
    bg = arr[10, 10]
    mask = np.linalg.norm(arr - bg, axis=2) > 9.0
    ys, xs = np.where(mask)
    if len(ys) < 10:
        return im.resize((target_h, target_h), Image.Resampling.LANCZOS)
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    pad = int((y1 - y0) * 0.14)
    crop = im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))
    scale = target_h / max(1, y1 - y0)
    return crop.resize((max(1, int(crop.width * scale)), max(1, int(crop.height * scale))), Image.Resampling.LANCZOS)


def compose_family(family: str, specs: list[dict]):
    out_dir = BOARDS_REC / family
    out_dir.mkdir(parents=True, exist_ok=True)
    n = len(specs)
    cols = 5 if n == 10 else (3 if n == 9 else 4)
    rows = (n + cols - 1) // cols

    # 1. Collection Board 3D
    card_w, card_h, gap, mx, top_y = 380, 495, 22, 48, 130
    W = mx * 2 + cols * card_w + (cols - 1) * gap
    H = top_y + rows * card_h + (rows - 1) * gap + 52
    c = Image.new("RGB", (W, H), (249, 245, 239))
    d = ImageDraw.Draw(c)
    d.text((mx, 32), f"DIORAMATES · {family.upper()} COLLECTION (RECOVERED 3D SOURCE CANDIDATES)", fill=(58, 44, 42), font=load_font(30, True))
    d.text((mx, 74), f"{n} native variants · Equal artistic care at every rarity · Blender 5.3 Cycles (denoised, Khronos PBR Neutral) · Provisional awaiting human approval", fill=(112, 96, 94), font=load_font(16))

    for i, sp in enumerate(specs):
        r, col = divmod(i, cols)
        x = mx + col * (card_w + gap)
        y = top_y + r * (card_h + gap)
        d.rounded_rectangle([x, y, x + card_w, y + card_h], radius=16, fill=(255, 253, 250), outline=(226, 218, 208), width=2)
        p34 = Path(sp["preview_34"])
        c.paste(fit_box(p34, card_w - 28, 300, bg=(251, 245, 238)), (x + 14, y + 14))

        d.text((x + 18, y + 324), sp["id"], fill=(120, 106, 104), font=load_font(14, True))
        d.text((x + 18, y + 344), sp["name"].upper(), fill=(58, 44, 42), font=load_font(20, True))

        rar = sp["rarity"].lower()
        rcol = RARITY_COLORS.get(rar, (140, 140, 140))
        rb_txt = rar.upper()
        rbw = d.textlength(rb_txt, font=load_font(12, True)) + 20
        d.rounded_rectangle([x + 18, y + 378, x + 18 + rbw, y + 402], radius=10, fill=rcol)
        d.text((x + 28, y + 382), rb_txt, fill=(255, 255, 255), font=load_font(12, True))

        # Swatches
        sw = sp.get("palette", [])[:4]
        sx0 = x + 18
        for hx in sw:
            clean = hx.lstrip("#")
            if len(clean) == 6:
                rgb = (int(clean[0:2], 16), int(clean[2:4], 16), int(clean[4:6], 16))
            else:
                rgb = (210, 210, 210)
            d.rounded_rectangle([sx0, y + 416, sx0 + 72, y + 440], radius=6, fill=rgb, outline=(218, 210, 200))
            d.text((sx0 + 6, y + 444), hx[:7].upper(), fill=(104, 92, 90), font=load_font(11))
            sx0 += 86

        dims = sp["dimensions"]
        d.text((x + 18, y + 466), f"{sp['total_tris']:,} tris · {dims['width_x_cm']:.1f}×{dims['depth_y_cm']:.1f}×{dims['height_z_cm']:.1f} cm", fill=(124, 112, 108), font=load_font(12))

    board_3d = out_dir / f"{family}-recovery-board-3d.png"
    c.save(board_3d)
    print("WROTE", board_3d)

    # 2. 3-Tier Comparison Board (Top: Ref | Middle: Old A02 | Bottom: New Recovered)
    ref_im = Image.open(REF_MAP[family]).convert("RGB")
    old_3d_path = BOARDS_OLD / family / f"{family}-collection-board-3d.png"
    CW = 1800
    def scale_to_w(im_path: Path):
        im = Image.open(im_path).convert("RGB")
        nh = int(im.height * (CW - 80) / im.width)
        return im.resize((CW - 80, nh), Image.Resampling.LANCZOS)

    im_ref = scale_to_w(REF_MAP[family])
    im_old = scale_to_w(old_3d_path) if old_3d_path.exists() else None
    im_new = scale_to_w(board_3d)
    total_h = 120 + im_ref.height + 56 + (im_old.height + 56 if im_old else 0) + im_new.height + 60
    comp = Image.new("RGB", (CW, total_h), (245, 241, 235))
    cd = ImageDraw.Draw(comp)
    cd.text((40, 28), f"{family.upper()} A02-R COMPARISON · TOP: AUTHORITATIVE REF | MID: OLD A02 | BOTTOM: RECOVERED 3D", fill=(48, 39, 46), font=load_font(26, True))
    yy = 94
    cd.text((40, yy - 24), "1. AUTHORITATIVE USER REFERENCE", fill=(86, 72, 76), font=load_font(16, True))
    comp.paste(im_ref, (40, yy))
    yy += im_ref.height + 56
    if im_old is not None:
        cd.text((40, yy - 24), "2. PREVIOUS A02 BASELINE (PRESERVED UNTOUCHED)", fill=(138, 86, 76), font=load_font(16, True))
        comp.paste(im_old, (40, yy))
        yy += im_old.height + 56
    cd.text((40, yy - 24), "3. NEW RECOVERED 3D SOURCE CANDIDATES (PROVISIONAL)", fill=(52, 122, 86), font=load_font(16, True))
    comp.paste(im_new, (40, yy))
    comp_path = out_dir / f"{family}-recovery-comparison.png"
    comp.save(comp_path)
    print("WROTE", comp_path)

    # 3. Blind Rarity Row (no names/badges/frames!) + 96px Desktop Readability
    BW = max(1400, 80 + n * 190)
    BH = 540
    bb = Image.new("RGB", (BW, BH), (246, 242, 236))
    bd = ImageDraw.Draw(bb)
    bd.text((40, 26), f"{family.upper()} · BLIND RARITY LINEUP (NO LABELS / NO BADGES) & 96 PX READABILITY", fill=(48, 39, 46), font=load_font(24, True))
    bd.text((40, 62), "Same scale, camera & lighting · Common through Legendary must all hold strong collectible appeal purely from geometry, patterns & finish", fill=(108, 96, 102), font=load_font(15))
    tw = (BW - 80) // n
    for i, sp in enumerate(specs):
        x = 40 + i * tw
        bb.paste(fit_box(Path(sp["preview_34"]), tw - 10, 230, bg=(251, 245, 238)), (x + 5, 110))
        sm96 = crop_by_height(Path(sp["preview_34"]), 96)
        bb.paste(sm96, (x + (tw - sm96.width) // 2, 370))
    bd.text((40, 346), "Actual 96 px desktop creature height:", fill=(96, 86, 92), font=load_font(14, True))
    blind_path = out_dir / f"{family}-blind-rarity-and-readability.png"
    bb.save(blind_path)
    print("WROTE", blind_path)


def main():
    fam = sys.argv[1]
    fdir = VAR_REC / fam
    metas = []
    for mp in sorted(fdir.glob("*/build-meta.json")):
        metas.append(json.loads(mp.read_text(encoding="utf-8")))
    if not metas:
        print(f"No build-meta.json found under {fdir}")
        sys.exit(1)
    compose_family(fam, metas)


if __name__ == "__main__":
    main()
