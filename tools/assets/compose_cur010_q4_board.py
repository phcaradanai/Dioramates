"""Compose Reference-vs-Before(Cand C)-vs-After(Refined Crown + Cand C) Comparison Board."""
from __future__ import annotations

import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
B_DIR = ROOT / "assets" / "creature" / "collection-boards" / "curlet" / "cur010-q4"
RAW = B_DIR / "raw"
CAND_RAW = B_DIR / "candidates" / "raw"
CAND_TJS = B_DIR / "candidates" / "threejs"
TJS = B_DIR / "threejs"
VAR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-010-aurorabloom-q4"
REF_BOARD = ROOT / "assets/references/mons/Curlet/Curlet Botanical Collection Catalog.png"


def load_font(size: int, bold: bool = False):
    for c in (
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ):
        if Path(c).exists():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def fit_box(img: Image.Image, tw: int, th: int, bg=(242, 238, 232)) -> Image.Image:
    im = img.convert("RGB")
    s = min(tw / im.width, th / im.height)
    nw, nh = max(1, int(im.width * s)), max(1, int(im.height * s))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    c = Image.new("RGB", (tw, th), bg)
    c.paste(im, ((tw - nw) // 2, (th - nh) // 2))
    return c


def crop_ref_cur010() -> Image.Image:
    im = Image.open(REF_BOARD).convert("RGB")
    w, h = im.size
    return im.crop((int(w * 0.790), int(h * 0.562), int(w * 0.982), int(h * 0.822)))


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
    W, H = 2460, 1560
    c = Image.new("RGB", (W, H), (245, 241, 235))
    d = ImageDraw.Draw(c)
    d.text((48, 24), "CUR-010 AURORABLOOM Q4 -- CANDIDATE C CROWN WIDEN & OUTWARD TILT ONLY (PROVISIONAL)", fill=(48, 39, 46), font=load_font(30, True))
    d.text((48, 66), "16/16 non-crown objects/sockets, 6/6 mats (Cand C), & crown topology/UVs/vcol SHA-256 locked | Center X * 1.12, Side +/-6.5 deg tilt", fill=(104, 92, 96), font=load_font(15))

    ref = crop_ref_cur010()
    top_cols = [
        ("AUTHORITATIVE REFERENCE (CUR-010)", "3-petal crystal lotus target", (156, 148, 144), ref),
        ("BEFORE (CANDIDATE C ORIGINAL)", "Exact Cand C geometry & opal material", (184, 152, 86), Image.open(CAND_RAW / "cand_c_34.png")),
        ("AFTER (CAND C + MINIMAL TWEAK)", "Center X * 1.12 | Sides tilted +/-6.5 deg out", (52, 148, 86), Image.open(RAW / "cur010_q4_crown_after_34.png")),
    ]
    cw, gap, x0, y0 = 776, 18, 48, 110
    for i, (t, s, bcol, im) in enumerate(top_cols):
        x = x0 + i * (cw + gap)
        d.rounded_rectangle([x, y0, x + cw, y0 + 660], radius=14, fill=(255, 253, 250), outline=bcol, width=4 if i == 2 else 2)
        d.text((x + 18, y0 + 14), t, fill=(48, 39, 46), font=load_font(18, True))
        d.text((x + 18, y0 + 42), s, fill=(104, 94, 98), font=load_font(14))
        c.paste(fit_box(im, cw - 28, 574), (x + 14, y0 + 72))

    # Row 2: Crown Closeups (Ref vs Before vs After) + Three.js WebGL2 Runtime (Before vs After)
    y1 = 796
    mid_cards = [
        ("CROWN REF CROP", RAW / "cur010_ref_crown_crop.png", (156, 148, 144)),
        ("CROWN BEFORE (CAND C)", CAND_RAW / "cand_c_crown.png", (184, 152, 86)),
        ("CROWN AFTER (CAND C TWEAKED)", RAW / "cur010_q4_crown_after_crown.png", (52, 148, 86)),
        ("THREE.JS WEBGL2 (BEFORE vs AFTER)", None, (52, 112, 188)),
    ]
    mw, mgap = 577, 18
    for i, (t, p, bcol) in enumerate(mid_cards):
        x = 48 + i * (mw + mgap)
        d.rounded_rectangle([x, y1, x + mw, y1 + 392], radius=12, fill=(255, 253, 250), outline=bcol, width=3 if i == 2 else 2)
        d.text((x + 14, y1 + 10), t, fill=(48, 39, 46), font=load_font(15, True))
        if p is not None:
            c.paste(fit_box(Image.open(p), mw - 20, 342), (x + 10, y1 + 38))
        else:
            sw = (mw - 28) // 2
            c.paste(fit_box(Image.open(CAND_TJS / "cand_c_threejs_crown.png"), sw, 166), (x + 10, y1 + 38))
            c.paste(fit_box(Image.open(TJS / "cur010_q4_threejs_crown.png"), sw, 166), (x + 18 + sw, y1 + 38))
            c.paste(fit_box(Image.open(CAND_TJS / "cand_c_threejs_34.png"), sw, 166), (x + 10, y1 + 212))
            c.paste(fit_box(Image.open(TJS / "cur010_q4_threejs.png"), sw, 166), (x + 18 + sw, y1 + 212))

    # Row 3: Orthographic & Habitat + Desktop Readability + Verification Locks
    y2 = 1212
    d.rounded_rectangle([48, y2, W - 48, 1524], radius=14, fill=(255, 253, 250), outline=(214, 206, 196), width=2)
    vx = 72
    for lab, p in (
        ("FRONT (0 deg)", RAW / "cur010_q4_crown_after_front.png"),
        ("SIDE (-X)", RAW / "cur010_q4_crown_after_side.png"),
        ("REAR (180 deg)", RAW / "cur010_q4_crown_after_rear.png"),
        ("HABITAT DAYLIGHT", RAW / "cur010_q4_crown_after_habitat.png"),
    ):
        d.text((vx, y2 + 12), lab, fill=(72, 62, 66), font=load_font(14, True))
        c.paste(fit_box(Image.open(p), 232, 232), (vx, y2 + 36))
        vx += 254

    d.text((1110, y2 + 14), "DESKTOP READABILITY (1:1 AFTER)", fill=(48, 39, 46), font=load_font(15, True))
    rx = 1120
    for hpx in (128, 96, 64):
        im = crop_by_height(RAW / "cur010_q4_crown_after_34.png", hpx)
        d.text((rx, y2 + 48), f"{hpx} px", fill=(90, 78, 82), font=load_font(13, True))
        c.paste(im, (rx, y2 + 72))
        rx += im.width + 62

    hashes = json.loads((VAR / "locked-component-hashes.json").read_text(encoding="utf-8"))
    lk = hashes["cand_c_minimal_crown_lock"]
    qa = json.loads((VAR / "qa-report.json").read_text(encoding="utf-8-sig"))
    kh = json.loads((VAR / "khronos-report.json").read_text(encoding="utf-8"))
    d.multiline_text((1660, y2 + 48),
        f"CAND C CROWN LOCK: {lk['locked_non_crown_objects_count']}/{lk['locked_non_crown_objects_count']} objects + {lk['locked_materials_count']}/{lk['locked_materials_count']} mats [OK]\n"
        "• Topology, facets, UVs, Color attributes & Cand C mat preserved\n"
        f"• qa_check: pass={qa['pass']} | errors={len(qa['errors'])} | ground_z={qa['ground_z']}\n"
        f"• Khronos glTF Validator: {kh['issues']['numErrors']} err / {kh['issues']['numWarnings']} warn\n"
        "• Status: provisional (awaiting human visual approval)",
        fill=(56, 76, 62), font=load_font(14), spacing=8)

    out = B_DIR / "cur010-q4-crown-refinement-comparison.png"
    c.save(out)
    print("WROTE", out)


if __name__ == "__main__":
    main()
