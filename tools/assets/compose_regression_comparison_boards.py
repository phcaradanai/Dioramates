"""Compose the two required read-only regression comparison boards (Pillow only, ZERO geometry edits):
1. assets/creature/collection-boards-recovery/curlet/curlet-revision-regression-board.png
2. assets/creature/collection-boards-recovery/curlet/cur010-q2-vs-latest-recovery.png
"""
from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "assets" / "creature" / "collection-boards-recovery" / "curlet"
CUR_REF_BOARD = ROOT / "assets/references/mons/Curlet/Curlet Botanical Collection Catalog.png"
OLD_CUR = ROOT / "assets/creature/variants/curlet"
REC_CUR = ROOT / "assets/creature/variants-recovery/curlet"

CUR_IDS = [
    ("CUR-001", "Original Curlet", "CUR-001-original-curlet"),
    ("CUR-002", "Beanlet", "CUR-002-beanlet"),
    ("CUR-003", "Berrybud", "CUR-003-berrybud"),
    ("CUR-004", "Cloverkin", "CUR-004-cloverkin"),
    ("CUR-005", "Bloomie", "CUR-005-bloomie"),
    ("CUR-006", "Frostbud", "CUR-006-frostbud"),
    ("CUR-007", "Sporelet", "CUR-007-sporelet"),
    ("CUR-008", "Amberhorn", "CUR-008-amberhorn"),
    ("CUR-009", "Moonpetal", "CUR-009-moonpetal"),
    ("CUR-010", "Aurorabloom", "CUR-010-aurorabloom"),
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


def fit_box(img: Image.Image, tw: int, th: int, bg=(246, 242, 236)) -> Image.Image:
    im = img.convert("RGB")
    scale = min(tw / im.width, th / im.height)
    nw, nh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    c = Image.new("RGB", (tw, th), bg)
    c.paste(im, ((tw - nw) // 2, (th - nh) // 2))
    return c


def crop_curlet_ref(idx: int) -> Image.Image:
    im = Image.open(CUR_REF_BOARD).convert("RGB")
    w, h = im.size
    r, col = divmod(idx, 5)
    # Approximate clean card crops on the 5x2 Curlet catalog
    x0 = int(w * (0.042 + col * 0.1835))
    x1 = int(x0 + w * 0.180)
    y0 = int(h * (0.145 + r * 0.422))
    y1 = int(y0 + h * 0.285)
    return im.crop((x0, y0, x1, y1))


def compose_curlet_regression_board():
    W, H = 2240, 1080
    c = Image.new("RGB", (W, H), (245, 241, 235))
    d = ImageDraw.Draw(c)
    d.text((40, 26), "CURLET REVISION REGRESSION COMPARISON · REFERENCE vs. BEST EXISTING vs. REJECTED RECOVERY", fill=(48, 39, 46), font=load_font(28, True))
    d.text((40, 64), "Read-only comparison of existing renders · Root cause: build_curlet_recovery_batch.py ignored KEEP and never loaded curlet-hero.blend", fill=(116, 94, 96), font=load_font(16))

    row_labels = [
        ("1. AUTHORITATIVE REFERENCE", (76, 66, 70), 110),
        ("2. BEST EXISTING CANDIDATES (c706ba4 · CUR-010 = Q2 e7f109b)", (48, 128, 82), 426),
        ("3. REJECTED LATEST RECOVERY (a20c77e — taller SDF egg, long legs, small eyes)", (176, 56, 60), 742),
    ]
    cw, gap, x0 = 208, 9, 40
    for r_idx, (rtitle, rcol, ry) in enumerate(row_labels):
        d.text((x0, ry), rtitle, fill=rcol, font=load_font(16, True))
        for i, (vid, name, slug) in enumerate(CUR_IDS):
            x = x0 + i * (cw + gap)
            y = ry + 26
            border = (62, 148, 96) if r_idx == 1 else ((190, 78, 78) if r_idx == 2 else (218, 210, 200))
            d.rounded_rectangle([x, y, x + cw, y + 268], radius=10, fill=(255, 253, 250), outline=border, width=2)
            if r_idx == 0:
                tile = fit_box(crop_curlet_ref(i), cw - 12, 224, bg=(252, 247, 241))
            elif r_idx == 1:
                if vid == "CUR-010":
                    q2_sheet = Image.open(ROOT / "assets/creature/collection-boards/curlet/q2/cur010-q2-reference-matched.png").convert("RGB")
                    qw, qh = q2_sheet.size
                    tile = fit_box(q2_sheet.crop((int(qw * 0.676), int(qh * 0.16), int(qw * 0.968), int(qh * 0.87))), cw - 12, 224, bg=(232, 226, 218))
                else:
                    p = OLD_CUR / slug / "previews" / f"{vid}-render-three-quarter.png"
                    tile = fit_box(Image.open(p), cw - 12, 224, bg=(232, 226, 218))
            else:
                p = REC_CUR / slug / "previews" / f"{vid}-34.png"
                tile = fit_box(Image.open(p), cw - 12, 224, bg=(250, 244, 238))
            c.paste(tile, (x + 6, y + 6))
            d.text((x + 10, y + 238), f"{vid} {name}", fill=(58, 48, 52), font=load_font(12, True))

    out = OUT_DIR / "curlet-revision-regression-board.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    c.save(out)
    print("WROTE", out)


def compose_cur010_comparison():
    W, H = 2240, 820
    c = Image.new("RGB", (W, H), (245, 241, 235))
    d = ImageDraw.Draw(c)
    d.text((40, 26), "CUR-010 AURORABLOOM · REVISION COMPARISON & COMPONENT LOCK", fill=(48, 39, 46), font=load_font(28, True))
    d.text((40, 66), "Q2 (e7f109b) is the preferred LOCKED recovery base — refine ONLY crystal-lotus geometry, faceting, crystal shader, tail volume & aurora sweep", fill=(96, 86, 90), font=load_font(16))

    q1_sheet = Image.open(ROOT / "assets/creature/collection-boards/curlet/q1/cur010-q1-hero-comparison.png").convert("RGB")
    q2_sheet = Image.open(ROOT / "assets/creature/collection-boards/curlet/q2/cur010-q2-reference-matched.png").convert("RGB")
    qw, qh = q2_sheet.size
    q1w, q1h = q1_sheet.size

    panels = [
        ("1. AUTHORITATIVE REF", "Target design", (210, 202, 192), crop_curlet_ref(9), "Target:\n• Wide opal lotus crown\n• Plump curved crystal tail\n• Forehead opal buds\n• Flowing aurora curves"),
        ("2. OLD A02 (c706ba4)", "Superseded", (200, 192, 186), q1_sheet.crop((int(q1w * 0.348), int(q1h * 0.16), int(q1w * 0.642), int(q1h * 0.87))), "Issues:\n• Multi-shard cluster\n• Flat stripe decals\n• Bulky upright base"),
        ("3. Q1 HERO (12b39e4)", "Superseded", (200, 192, 186), q1_sheet.crop((int(q1w * 0.676), int(q1h * 0.16), int(q1w * 0.968), int(q1h * 0.87))), "Progress:\n• Better mochi orb\n• Clean aurora curve\n• Faceted shard petals"),
        ("4. Q2 HERO (e7f109b)", "PREFERRED BASE", (52, 148, 86), q2_sheet.crop((int(qw * 0.676), int(qh * 0.16), int(qw * 0.968), int(qh * 0.87))), "LOCKED: body, face, UV\n  eyes, blush, feet, grad\nREFINE: lotus width,\n  faceting, crystal tail"),
        ("5. LATEST REC (a20c77e)", "REJECTED", (184, 58, 62), Image.open(REC_CUR / "CUR-010-aurorabloom/previews/CUR-010-34.png"), "REGRESSION:\n• Tall glossy egg body\n• Generic long legs\n• Purple/green spikes"),
    ]
    pw, gap, x0, y0 = 420, 15, 40, 118
    for i, (title, badge, bcol, img, note) in enumerate(panels):
        x = x0 + i * (pw + gap)
        d.rounded_rectangle([x, y0, x + pw, y0 + 658], radius=14, fill=(255, 253, 250), outline=bcol, width=3 if i in (3, 4) else 2)
        d.text((x + 14, y0 + 12), title, fill=(48, 39, 46), font=load_font(17, True))
        bw = d.textlength(badge, font=load_font(12, True)) + 16
        d.rounded_rectangle([x + pw - bw - 12, y0 + 13, x + pw - 12, y0 + 36], radius=9, fill=bcol)
        d.text((x + pw - bw - 4, y0 + 16), badge, fill=(255, 255, 255), font=load_font(12, True))
        c.paste(fit_box(img, pw - 24, 460, bg=(244, 239, 233)), (x + 12, y0 + 48))
        d.multiline_text((x + 16, y0 + 522), note, fill=(78, 68, 72), font=load_font(14), spacing=5)

    out = OUT_DIR / "cur010-q2-vs-latest-recovery.png"
    c.save(out)
    print("WROTE", out)


if __name__ == "__main__":
    compose_curlet_regression_board()
    compose_cur010_comparison()
