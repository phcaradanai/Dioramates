"""Compose the 3-Candidate Crystal Optical-Clarity Selection Board (Cycles + Three.js WebGL2)."""
from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
B_DIR = ROOT / "assets" / "creature" / "collection-boards" / "curlet" / "cur010-q4"
CAND_DIR = B_DIR / "candidates"
RAW = CAND_DIR / "raw"
TJS = CAND_DIR / "threejs"


def load_font(size: int, bold: bool = False):
    for c in (
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ):
        if Path(c).exists():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def fit_box(img: Image.Image, tw: int, th: int, bg=(226, 220, 214)) -> Image.Image:
    im = img.convert("RGB")
    s = min(tw / im.width, th / im.height)
    nw, nh = max(1, int(im.width * s)), max(1, int(im.height * s))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    c = Image.new("RGB", (tw, th), bg)
    c.paste(im, ((tw - nw) // 2, (th - nh) // 2))
    return c


def main():
    W, H = 2560, 1740
    c = Image.new("RGB", (W, H), (242, 238, 232))
    d = ImageDraw.Draw(c)
    d.text((48, 22), "CUR-010 AURORABLOOM Q4 -- CRYSTAL OPTICAL CLARITY CANDIDATES (SELECT WINNER)", fill=(44, 36, 42), font=load_font(30, True))
    d.text((48, 64), "Identical lighting & locked Q4 geometry (19/19 objects & 5/5 non-crystal mats SHA-256 identical) | Testing Transmission 0.86-0.94, Roughness 0.022-0.055 & pastel tint depth", fill=(96, 86, 90), font=load_font(15))

    cols = [
        ("BASE Q4 (RESTORED Q1)", "Transm 0.66 | R 0.08 | Raw VCol", (150, 142, 138), "base"),
        ("CANDIDATE A: PASTEL QUARTZ GEM", "Transm 0.86 | R 0.045 | IOR 1.50 | VolAbs", (52, 148, 86), "cand_a"),
        ("CANDIDATE B: CLEAR PRISM GEM", "Transm 0.94 | R 0.022 | IOR 1.55 | Disp 0.25", (52, 112, 188), "cand_b"),
        ("CANDIDATE C: AURORA OPAL GEM", "Transm 0.90 | R 0.055 | Film 500nm | Iridesc", (142, 86, 178), "cand_c"),
    ]
    cw, gap, x0 = 602, 18, 48

    rows = [
        ("CYCLES: BROWS & LOWER LOTUS CLOSE-UP", 106, 496, lambda tag: RAW / f"{tag}_brows.png"),
        ("CYCLES: CROWN LOTUS CLOSE-UP", 618, 496, lambda tag: RAW / f"{tag}_crown.png"),
        ("THREE.JS WEBGL2: CLOSE-UP & 3/4", 1130, 560, None),
    ]

    for row_label, y0, rh, path_fn in rows:
        for i, (t, s, bcol, tag) in enumerate(cols):
            x = x0 + i * (cw + gap)
            d.rounded_rectangle([x, y0, x + cw, y0 + rh], radius=14, fill=(254, 252, 249), outline=bcol, width=3 if i > 0 else 2)
            d.text((x + 16, y0 + 12), t, fill=(44, 36, 42), font=load_font(17, True))
            d.text((x + 16, y0 + 36), s, fill=(98, 88, 92), font=load_font(13))
            if path_fn is not None:
                c.paste(fit_box(Image.open(path_fn(tag)), cw - 24, rh - 76), (x + 12, y0 + 62))
            else:
                # Split Three.js row into side-by-side Close-up + Full 3/4
                sub_w = (cw - 32) // 2
                c.paste(fit_box(Image.open(TJS / f"{tag}_threejs_crown.png"), sub_w, 232), (x + 12, y0 + 64))
                c.paste(fit_box(Image.open(TJS / f"{tag}_threejs_brows.png"), sub_w, 232), (x + 20 + sub_w, y0 + 64))
                if tag == "base":
                    c.paste(fit_box(Image.open(TJS / f"{tag}_threejs_34.png"), cw - 24, 232), (x + 12, y0 + 308))
                else:
                    # Show both Cycles 3/4 and Three.js 3/4 side-by-side!
                    c.paste(fit_box(Image.open(RAW / f"{tag}_34.png"), sub_w, 232), (x + 12, y0 + 308))
                    c.paste(fit_box(Image.open(TJS / f"{tag}_threejs_34.png"), sub_w, 232), (x + 20 + sub_w, y0 + 308))
                    d.text((x + 16, y0 + 542), "Cycles 3/4          |          Three.js WebGL2 3/4", fill=(88, 80, 84), font=load_font(12, True))

    out = B_DIR / "cur010-q4-crystal-candidates-comparison.png"
    c.save(out)
    print("WROTE", out)


if __name__ == "__main__":
    main()
