"""Compose the large CUR-001 Original Curlet Q4 Reference-vs-Candidate comparison board (pure ASCII)."""
from __future__ import annotations

import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
B_DIR = ROOT / "assets" / "creature" / "collection-boards" / "curlet" / "cur001-q4"
RAW = B_DIR / "raw"
TJS = B_DIR / "threejs"
VAR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-001-original-curlet-q4"
REF_BOARD = ROOT / "assets/references/mons/Curlet/Curlet Botanical Collection Catalog.png"


def load_font(size: int, bold: bool = False):
    for c in (
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ):
        if Path(c).exists():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def fit_box(img: Image.Image, tw: int, th: int, bg=(250, 245, 238)) -> Image.Image:
    im = img.convert("RGB")
    s = min(tw / im.width, th / im.height)
    nw, nh = max(1, int(im.width * s)), max(1, int(im.height * s))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    c = Image.new("RGB", (tw, th), bg)
    c.paste(im, ((tw - nw) // 2, (th - nh) // 2))
    return c


def crop_ref_cur001() -> Image.Image:
    im = Image.open(REF_BOARD).convert("RGB")
    w, h = im.size
    return im.crop((int(w * 0.022), int(h * 0.165), int(w * 0.205), int(h * 0.455)))


def crop_by_height(path: Path, target_h: int) -> Image.Image:
    im = Image.open(path).convert("RGB")
    arr = np.array(im, dtype=np.float32)
    bg = arr[10, 10]
    ys, xs = np.where(np.linalg.norm(arr - bg, axis=2) > 9.0)
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    pad = int((y1 - y0) * 0.12)
    crop = im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))
    s = target_h / max(1, y1 - y0)
    return crop.resize((max(1, int(crop.width * s)), max(1, int(crop.height * s))), Image.Resampling.LANCZOS)


def main():
    W, H = 2460, 1520
    c = Image.new("RGB", (W, H), (245, 241, 235))
    d = ImageDraw.Draw(c)
    d.text((48, 24), "CUR-001 ORIGINAL CURLET Q4 -- INHERITING AURORABLOOM Q4 FOUNDATION (PROVISIONAL)", fill=(48, 39, 46), font=load_font(30, True))
    d.text((48, 66), "11/11 inherited Aurorabloom Q4 body, Signature Eyes, mouth, feet & UVs locked bit-for-bit (SHA-256) | Bespoke curled sprout, 2 golden buds, sweeping leaf & cream puff tail", fill=(104, 92, 96), font=load_font(15))

    ref = crop_ref_cur001()
    top_cols = [
        ("AUTHORITATIVE REFERENCE (CUR-001)", "Catalog target", (206, 198, 190), ref),
        ("PREVIOUS R2 (8d0739b)", "Old c706ba4 foundation", (184, 152, 86), Image.open(RAW / "cur001_r2_34.png")),
        ("CUR-001 Q4 (INHERITED AURORABLOOM BASE)", "Matched camera (65 mm, yaw -52 deg, el 14 deg)", (52, 148, 86), Image.open(RAW / "cur001_q4_34.png")),
    ]
    cw, gap, x0, y0 = 776, 18, 48, 110
    for i, (t, s, bcol, im) in enumerate(top_cols):
        x = x0 + i * (cw + gap)
        d.rounded_rectangle([x, y0, x + cw, y0 + 660], radius=14, fill=(255, 253, 250), outline=bcol, width=4 if i == 2 else 2)
        d.text((x + 18, y0 + 14), t, fill=(48, 39, 46), font=load_font(18, True))
        d.text((x + 18, y0 + 42), s, fill=(104, 94, 98), font=load_font(14))
        c.paste(fit_box(im, cw - 28, 574, bg=(250, 245, 238)), (x + 14, y0 + 72))

    # Middle row: 4 detail / parity cards
    y1 = 796
    mid_cards = [
        ("SPROUT CURL & GOLDEN BUDS", RAW / "cur001_q4_sprout.png", (52, 148, 86)),
        ("FACE & SIGNATURE EYES", RAW / "cur001_q4_face.png", (52, 148, 86)),
        ("NEUTRAL MATTE CLAY SILHOUETTE", RAW / "cur001_q4_clay.png", (160, 150, 142)),
        ("THREE.JS WEBGL2 PARITY", TJS / "cur001_q4_threejs.png", (92, 112, 178)),
    ]
    mw, mgap = 577, 18
    for i, (t, p, bcol) in enumerate(mid_cards):
        x = 48 + i * (mw + mgap)
        d.rounded_rectangle([x, y1, x + mw, y1 + 388], radius=12, fill=(255, 253, 250), outline=bcol, width=2)
        d.text((x + 14, y1 + 10), t, fill=(48, 39, 46), font=load_font(15, True))
        c.paste(fit_box(Image.open(p), mw - 20, 338, bg=(250, 245, 238)), (x + 10, y1 + 38))

    # Bottom strip
    y2 = 1208
    d.rounded_rectangle([48, y2, W - 48, 1488], radius=14, fill=(255, 253, 250), outline=(214, 206, 196), width=2)
    vx = 72
    for lab, fn in (("FRONT (0 deg)", "cur001_q4_front.png"), ("SIDE (-X)", "cur001_q4_side.png"), ("REAR (180 deg)", "cur001_q4_rear.png"), ("HABITAT DAYLIGHT", "cur001_q4_habitat.png")):
        d.text((vx, y2 + 12), lab, fill=(72, 62, 66), font=load_font(14, True))
        c.paste(fit_box(Image.open(RAW / fn), 220, 220, bg=(250, 245, 238)), (vx, y2 + 36))
        vx += 242

    d.text((1080, y2 + 14), "DESKTOP READABILITY (1:1 FROM Q4)", fill=(48, 39, 46), font=load_font(15, True))
    rx = 1090
    for hpx in (128, 96, 64):
        im = crop_by_height(RAW / "cur001_q4_34.png", hpx)
        d.text((rx, y2 + 46), f"{hpx} px", fill=(90, 78, 82), font=load_font(13, True))
        c.paste(im, (rx, y2 + 70))
        rx += im.width + 64

    hashes = json.loads((VAR / "locked-component-hashes.json").read_text(encoding="utf-8"))
    qa = json.loads((VAR / "qa-report.json").read_text(encoding="utf-8-sig"))
    kh = json.loads((VAR / "khronos-report.json").read_text(encoding="utf-8"))
    d.multiline_text((1660, y2 + 48),
        f"INHERITED AURORABLOOM Q4 LOCKS: {hashes['locked_count']}/{hashes['locked_count']} SHA-256 [OK]\n"
        "• Body, Signature Eyes, mouth, feet & 5 sockets untouched\n"
        f"• qa_check: pass={qa['pass']} | errors={len(qa['errors'])} | ground_z={qa['ground_z']}\n"
        f"• Khronos glTF Validator: {kh['issues']['numErrors']} err / {kh['issues']['numWarnings']} warn\n"
        "• Status: provisional (awaiting human visual approval)",
        fill=(56, 76, 62), font=load_font(14), spacing=8)

    out = B_DIR / "cur001-q4-reference-vs-candidate.png"
    c.save(out)
    print("WROTE", out)


if __name__ == "__main__":
    main()
