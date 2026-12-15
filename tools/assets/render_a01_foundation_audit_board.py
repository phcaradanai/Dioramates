"""Compose the 7-family A01 foundation visual audit contact sheet.

Reads existing reference-vs-3D sheets / lineup (read-only) and produces:
  assets/creature/lineup/a01-foundation-audit-board.png
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "creature" / "lineup" / "a01-foundation-audit-board.png"

FAMILIES = [
    ("Curlet", "KEEP", (64, 152, 96), "Frozen runtime anchor (60.9x68.4x85.0 cm)\nPreserve curlet-hero.blend unmodified",
     None, ROOT / "assets/creature/lineup/seven-family-3d-lineup.png", "curlet_crop"),
    ("Pipkin", "REFINE", (214, 148, 42), "Thin blade ears in side view\nProud cheeks & flat peach rolloff",
     ROOT / "assets/references/mons/Adorable Peach Bunny Chibi Toy.png",
     ROOT / "assets/creature/pipkin/previews/pipkin-reference-vs-3d.png", "sheet"),
    ("Puddlim", "REFINE", (214, 148, 42), "Stubby vertical disc tail\nSquat cushion legs vs reference",
     ROOT / "assets/references/mons/Kawaii Aqua Blob Whale in Studio Light.png",
     ROOT / "assets/creature/puddlim/previews/puddlim-reference-vs-3d.png", "sheet"),
    ("Cinderpuff", "REBUILD", (196, 68, 68), "Pinched cone horns & wrong angle\nOnion bulge vs rounded onigiri dome",
     ROOT / "assets/references/mons/Pastel Apricot Monster with Coral Horns.png",
     ROOT / "assets/creature/cinderpuff/previews/cinderpuff-reference-vs-3d.png", "sheet"),
    ("Nimbus", "REBUILD (P0)", (168, 38, 62), "3 lumpy lobes / flat 38 cm depth\nDecimated tris + mouth coplanar pairs",
     ROOT / "assets/references/mons/Cute Chibi Cloud with Rosy Cheeks.png",
     ROOT / "assets/creature/nimbus/previews/nimbus-reference-vs-3d.png", "sheet"),
    ("Noctule", "REFINE", (214, 148, 42), "Flat vertical slab wings\nThin sharp ears & boxy feet",
     ROOT / "assets/references/mons/Cute Lavender Cat Cube with Mint Wings.png",
     ROOT / "assets/creature/noctule/previews/noctule-reference-vs-3d.png", "sheet"),
    ("Grubbin", "REFINE", (214, 148, 42), "Sharp star-nose tips\nWedge-shaped front feet vs plump nubs",
     ROOT / "assets/references/mons/Cute Mochi Seal with Starry Nose.png",
     ROOT / "assets/creature/grubbin/previews/grubbin-reference-vs-3d.png", "sheet"),
]


def load_font(size: int, bold: bool = False):
    candidates = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for c in candidates:
        if Path(c).exists():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def fit_box(img: Image.Image, tw: int, th: int, bg=(243, 239, 232)) -> Image.Image:
    im = img.convert("RGB")
    scale = min(tw / im.width, th / im.height)
    nw, nh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (tw, th), bg)
    canvas.paste(im, ((tw - nw) // 2, (th - nh) // 2))
    return canvas


def extract_3d_from_sheet(sheet_path: Path) -> Image.Image:
    im = Image.open(sheet_path).convert("RGB")
    w, h = im.size
    # Top-right panel of the existing A01 reference-vs-3d board
    return im.crop((int(w * 0.515), int(h * 0.10), int(w * 0.935), int(h * 0.585)))


def extract_side_from_sheet(sheet_path: Path) -> Image.Image:
    im = Image.open(sheet_path).convert("RGB")
    w, h = im.size
    # Bottom-middle panel (SIDE +X runtime) of the existing A01 reference-vs-3d board
    return im.crop((int(w * 0.402), int(h * 0.635), int(w * 0.598), int(h * 0.922)))


def main():
    W, H = 2200, 1280
    bg = (245, 241, 235)
    canvas = Image.new("RGB", (W, H), bg)
    draw = ImageDraw.Draw(canvas)

    f_title = load_font(34, True)
    f_sub = load_font(18, False)
    f_name = load_font(22, True)
    f_badge = load_font(15, True)
    f_note = load_font(14, False)

    draw.text((56, 36), "DIORAMATES · A01 SEVEN-FAMILY FOUNDATION VISUAL AUDIT", fill=(48, 39, 46), font=f_title)
    draw.text((56, 82), "Frozen A01 baseline (commit 8daa085) vs. authoritative references  ·  Technical PASS does not exempt visual audit  ·  Nimbus = P0 benchmark", fill=(108, 96, 102), font=f_sub)

    cols = 4
    margin_x, top_y = 56, 140
    gap_x, gap_y = 28, 28
    card_w = (W - margin_x * 2 - gap_x * (cols - 1)) // cols
    card_h = 520

    for idx, (name, status, badge_col, note, ref_path, sheet_path, mode) in enumerate(FAMILIES):
        r, c = divmod(idx, cols)
        x0 = margin_x + c * (card_w + gap_x)
        y0 = top_y + r * (card_h + gap_y)
        draw.rounded_rectangle([x0, y0, x0 + card_w, y0 + card_h], radius=16, fill=(255, 253, 250), outline=(218, 210, 200), width=2)

        # Header
        draw.text((x0 + 18, y0 + 14), name, fill=(48, 39, 46), font=f_name)
        bw = draw.textlength(status, font=f_badge) + 22
        draw.rounded_rectangle([x0 + card_w - bw - 16, y0 + 14, x0 + card_w - 16, y0 + 42], radius=12, fill=badge_col)
        draw.text((x0 + card_w - bw - 5, y0 + 19), status, fill=(255, 255, 255), font=f_badge)

        img_w = card_w - 36
        if mode == "curlet_crop":
            lineup = Image.open(sheet_path).convert("RGB")
            lw, lh = lineup.size
            crop = lineup.crop((int(lw * 0.42), int(lh * 0.23), int(lw * 0.58), int(lh * 0.68)))
            panel = fit_box(crop, img_w, 340, bg=(236, 231, 224))
            canvas.paste(panel, (x0 + 18, y0 + 58))
            draw.text((x0 + 24, y0 + 64), "RUNTIME REF", fill=(90, 82, 86), font=f_note)
        else:
            ref_im = Image.open(ref_path).convert("RGB")
            r3d_im = extract_3d_from_sheet(sheet_path)
            half_w = (img_w - 10) // 2
            p_ref = fit_box(ref_im, half_w, 165, bg=(252, 247, 241))
            p_3d = fit_box(r3d_im, half_w, 165, bg=(232, 227, 220))
            canvas.paste(p_ref, (x0 + 18, y0 + 58))
            canvas.paste(p_3d, (x0 + 18 + half_w + 10, y0 + 58))
            # Show SIDE (+X) profile crop below to expose depth/thickness defects
            side_im = extract_side_from_sheet(sheet_path)
            p_big = fit_box(side_im, img_w, 165, bg=(232, 227, 220))
            canvas.paste(p_big, (x0 + 18, y0 + 233))
            draw.text((x0 + 24, y0 + 62), "REF", fill=(95, 85, 90), font=f_note)
            draw.text((x0 + 24 + half_w + 10, y0 + 62), "A01 3D (3/4)", fill=(95, 85, 90), font=f_note)
            draw.text((x0 + 24, y0 + 239), "A01 SIDE (+X)", fill=(95, 85, 90), font=f_note)

        # Notes
        draw.multiline_text((x0 + 18, y0 + 414), note, fill=(84, 74, 80), font=f_note, spacing=6)

    # 8th slot: Summary legend card
    r, c = 1, 3
    x0 = margin_x + c * (card_w + gap_x)
    y0 = top_y + r * (card_h + gap_y)
    draw.rounded_rectangle([x0, y0, x0 + card_w, y0 + card_h], radius=16, fill=(248, 244, 238), outline=(210, 200, 190), width=2)
    draw.text((x0 + 22, y0 + 24), "RECOVERY PLAN", fill=(48, 39, 46), font=f_name)
    legend = (
        "KEEP (1): Curlet\n"
        "  Unmodified runtime anchor.\n\n"
        "REFINE (4): Pipkin, Puddlim,\n"
        "  Noctule, Grubbin\n"
        "  Deferred until Nimbus proves\n"
        "  the recovery pipeline.\n\n"
        "REBUILD (2): Cinderpuff,\n"
        "  Nimbus (P0 benchmark NOW)\n\n"
        "Next step:\n"
        "  Compare Nimbus Approach A\n"
        "  (Metaball + Voxel Remesh +\n"
        "  sculpt_ops + Quadriflow)\n"
        "  vs. Approach B (Quad Cage +\n"
        "  Catmull-Clark SubSurf)."
    )
    draw.multiline_text((x0 + 22, y0 + 76), legend, fill=(72, 62, 68), font=load_font(16, False), spacing=7)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(OUT)
    print(f"WROTE {OUT} ({W}x{H})")


if __name__ == "__main__":
    main()
