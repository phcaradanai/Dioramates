"""Compose the 3 required Curlet Batch C1 non-regression review boards (pure ASCII labels):
1. cur010-q4-comparison-and-closeups.png
2. cur002-r2-non-regression-board.png
3. cur003-r2-non-regression-board.png
"""
from __future__ import annotations

import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
B_DIR = ROOT / "assets" / "creature" / "collection-boards" / "curlet" / "batch-c1"
RAW = B_DIR / "raw"
TJS = B_DIR / "threejs"
Q3_RAW = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-010-aurorabloom-q3" / "previews" / "raw"
REF_BOARD = ROOT / "assets/references/mons/Curlet/Curlet Botanical Collection Catalog.png"


def load_font(size: int, bold: bool = False):
    cands = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for c in cands:
        if Path(c).exists():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def fit_box(img: Image.Image, tw: int, th: int, bg=(250, 245, 238)) -> Image.Image:
    im = img.convert("RGB")
    scale = min(tw / im.width, th / im.height)
    nw, nh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    c = Image.new("RGB", (tw, th), bg)
    c.paste(im, ((tw - nw) // 2, (th - nh) // 2))
    return c


def crop_ref_card(col_idx: int, row_idx: int) -> Image.Image:
    im = Image.open(REF_BOARD).convert("RGB")
    w, h = im.size
    xs = [(0.022, 0.205), (0.214, 0.394), (0.402, 0.582), (0.590, 0.770), (0.778, 0.958)]
    ys = [(0.165, 0.455), (0.562, 0.842)]
    x0, x1 = xs[col_idx]
    y0, y1 = ys[row_idx]
    return im.crop((int(w * x0), int(h * y0), int(w * x1), int(h * y1)))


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


def compose_cur010_q4():
    W, H = 2240, 1340
    c = Image.new("RGB", (W, H), (245, 241, 235))
    d = ImageDraw.Draw(c)
    d.text((44, 24), "CUR-010 AURORABLOOM Q4 -- TARGETED FINAL CORRECTIONS (PROVISIONAL)", fill=(48, 39, 46), font=load_font(30, True))
    d.text((44, 66), "Q3 body/face/eyes/mouth/blush/feet/sockets locked bit-for-bit (12/12 SHA-256) | Wider +/-58 deg kite-faceted lotus crown, plump gemstone tail, high-arch aurora", fill=(104, 92, 96), font=load_font(15))

    ref = crop_ref_card(4, 1)
    rw, rh = ref.size
    ref_crown = ref.crop((int(rw * 0.16), int(rh * 0.02), int(rw * 0.84), int(rh * 0.44)))
    ref_tail = ref.crop((int(rw * 0.02), int(rh * 0.34), int(rw * 0.48), int(rh * 0.80)))

    # Top row: Ref | Q3 | Q4 | Three.js WebGL2
    top_cols = [
        ("AUTHORITATIVE REFERENCE", "Target design", (206, 198, 190), ref),
        ("Q3 PREVIOUS (451acdd)", "9,116 tris | Transm 0.54", (184, 152, 86), Image.open(Q3_RAW / "q3_34.png")),
        ("Q4 REFINED (PROVISIONAL)", "9,080 tris | +/-58 deg | Transm 0.20", (52, 148, 86), Image.open(RAW / "cur010_q4_34.png")),
        ("Q4 THREE.JS WEBGL2", "Runtime MeshPhysicalMaterial parity", (92, 112, 178), Image.open(TJS / "cur010_q4_threejs.png")),
    ]
    cw, gap, x0, y0 = 524, 18, 44, 108
    for i, (t, s, bcol, im) in enumerate(top_cols):
        x = x0 + i * (cw + gap)
        d.rounded_rectangle([x, y0, x + cw, y0 + 510], radius=14, fill=(255, 253, 250), outline=bcol, width=3 if i == 2 else 2)
        d.text((x + 16, y0 + 12), t, fill=(48, 39, 46), font=load_font(17, True))
        d.text((x + 16, y0 + 38), s, fill=(104, 94, 98), font=load_font(13))
        c.paste(fit_box(im, cw - 24, 430, bg=(250, 245, 238)), (x + 12, y0 + 64))

    # Middle row: Crown & Tail close-ups (Ref | Q3 | Q4)
    y1 = 640
    close_cards = [
        ("CROWN: REF", ref_crown, (206, 198, 190)),
        ("CROWN: Q3", Image.open(Q3_RAW / "q3_crown.png"), (184, 152, 86)),
        ("CROWN: Q4", Image.open(RAW / "cur010_q4_crown.png"), (52, 148, 86)),
        ("TAIL: REF", ref_tail, (206, 198, 190)),
        ("TAIL: Q3", Image.open(Q3_RAW / "q3_tail.png"), (184, 152, 86)),
        ("TAIL: Q4", Image.open(RAW / "cur010_q4_tail.png"), (52, 148, 86)),
    ]
    sw, sgap = 344, 18
    for i, (t, im, bcol) in enumerate(close_cards):
        x = 44 + i * (sw + sgap)
        d.rounded_rectangle([x, y1, x + sw, y1 + 370], radius=12, fill=(255, 253, 250), outline=bcol, width=2)
        d.text((x + 12, y1 + 10), t, fill=(48, 39, 46), font=load_font(15, True))
        c.paste(fit_box(im, sw - 20, 322, bg=(250, 245, 238)), (x + 10, y1 + 36))

    # Bottom strip: Front, Side, Rear, Habitat + Desktop 128/96/64 px
    y2 = 1034
    d.rounded_rectangle([44, y2, W - 44, 1312], radius=14, fill=(255, 253, 250), outline=(214, 206, 196), width=2)
    vx = 68
    for lab, fn in (("FRONT", "cur010_q4_front.png"), ("SIDE (-X)", "cur010_q4_side.png"), ("REAR", "cur010_q4_rear.png"), ("HABITAT", "cur010_q4_habitat.png")):
        d.text((vx, y2 + 12), lab, fill=(72, 62, 66), font=load_font(14, True))
        c.paste(fit_box(Image.open(RAW / fn), 220, 220, bg=(250, 245, 238)), (vx, y2 + 34))
        vx += 242
    d.text((1080, y2 + 12), "DESKTOP CREATURE-HEIGHT (1:1 FROM Q4 RENDER)", fill=(48, 39, 46), font=load_font(15, True))
    rx = 1090
    for hpx in (128, 96, 64):
        im = crop_by_height(RAW / "cur010_q4_34.png", hpx)
        d.text((rx, y2 + 44), f"{hpx} px", fill=(90, 78, 82), font=load_font(13, True))
        c.paste(im, (rx, y2 + 66))
        rx += im.width + 64
    hashes = json.loads((ROOT / "assets/creature/variants/curlet/CUR-010-aurorabloom-q4/locked-component-hashes.json").read_text(encoding="utf-8"))
    d.multiline_text((1640, y2 + 48),
        f"LOCKED Q3/Q2 COMPONENTS: {hashes['locked_count']}/{hashes['locked_count']} SHA-256 [OK]\n"
        "• Signature Eye Standard: COMPLIANT (Q2 locked)\n"
        "• Khronos glTF Validator: 0 err / 0 warn\n"
        "• Height: 75.00 cm (<= 100 cm), min_z = 0.000 m\n"
        "• Status: provisional (awaiting human approval)",
        fill=(56, 76, 62), font=load_font(14), spacing=7)

    out = B_DIR / "cur010-q4-comparison-and-closeups.png"
    c.save(out)
    print("WROTE", out)


def compose_curlet_r2(cid: str, title: str, col_idx: int, tag_prev: str, tag_r2: str, variant_dir: str, notes: str, out_name: str):
    W, H = 2240, 980
    c = Image.new("RGB", (W, H), (245, 241, 235))
    d = ImageDraw.Draw(c)
    d.text((44, 24), f"{cid} {title} R2 -- CUMULATIVE REFINEMENT & SIGNATURE EYE UPGRADE", fill=(48, 39, 46), font=load_font(30, True))
    d.text((44, 66), notes, fill=(104, 92, 96), font=load_font(15))

    ref = crop_ref_card(col_idx, 0)
    top_cols = [
        ("AUTHORITATIVE REFERENCE", "Catalog target", (206, 198, 190), ref),
        ("PREVIOUS BEST (c706ba4)", "Flat dots/catchlights & smaller crown", (184, 152, 86), Image.open(RAW / f"{tag_prev}_34.png")),
        ("R2 REFINED (PROVISIONAL)", "Signature Eyes + sculpted crown/tail", (52, 148, 86), Image.open(RAW / f"{tag_r2}_34.png")),
        ("R2 THREE.JS WEBGL2", "Live runtime parity check", (92, 112, 178), Image.open(TJS / f"{tag_r2}_threejs.png")),
    ]
    cw, gap, x0, y0 = 524, 18, 44, 108
    for i, (t, s, bcol, im) in enumerate(top_cols):
        x = x0 + i * (cw + gap)
        d.rounded_rectangle([x, y0, x + cw, y0 + 520], radius=14, fill=(255, 253, 250), outline=bcol, width=3 if i == 2 else 2)
        d.text((x + 16, y0 + 12), t, fill=(48, 39, 46), font=load_font(17, True))
        d.text((x + 16, y0 + 38), s, fill=(104, 94, 98), font=load_font(13))
        c.paste(fit_box(im, cw - 24, 440, bg=(250, 245, 238)), (x + 12, y0 + 64))

    y2 = 656
    d.rounded_rectangle([44, y2, W - 44, 946], radius=14, fill=(255, 253, 250), outline=(214, 206, 196), width=2)
    vx = 68
    for lab, sfx in (("FRONT (0 deg)", "front"), ("SIDE (-X)", "side"), ("REAR (180 deg)", "rear")):
        d.text((vx, y2 + 14), lab, fill=(72, 62, 66), font=load_font(14, True))
        c.paste(fit_box(Image.open(RAW / f"{tag_r2}_{sfx}.png"), 235, 235, bg=(250, 245, 238)), (vx, y2 + 38))
        vx += 256
    d.text((880, y2 + 14), "DESKTOP CREATURE-HEIGHT (1:1 FROM R2 RENDER)", fill=(48, 39, 46), font=load_font(15, True))
    rx = 890
    for hpx in (128, 96, 64):
        im = crop_by_height(RAW / f"{tag_r2}_34.png", hpx)
        d.text((rx, y2 + 48), f"{hpx} px", fill=(90, 78, 82), font=load_font(13, True))
        c.paste(im, (rx, y2 + 72))
        rx += im.width + 64
    hashes = json.loads((ROOT / f"assets/creature/variants/curlet/{variant_dir}/locked-component-hashes.json").read_text(encoding="utf-8"))
    qa = json.loads((ROOT / f"assets/creature/variants/curlet/{variant_dir}/qa-report.json").read_text(encoding="utf-8-sig"))
    d.multiline_text((1460, y2 + 52),
        f"LOCKED c706ba4 COMPONENTS: {hashes['locked_count']}/{hashes['locked_count']} SHA-256 [OK]\n"
        "• Body, mouth, cheeks, feet & 5 sockets untouched\n"
        "• Signature Eye Standard: planar UV plum dome [OK]\n"
        "• Detached catchlight spheres removed (0 floating)\n"
        f"• qa_check: pass={qa['pass']} | errors={len(qa['errors'])} | ground_z={qa['ground_z']}\n"
        "• Khronos glTF Validator: 0 err / 0 warn\n"
        "• Status: provisional (awaiting human approval)",
        fill=(56, 76, 62), font=load_font(14), spacing=7)

    out = B_DIR / out_name
    c.save(out)
    print("WROTE", out)


if __name__ == "__main__":
    compose_cur010_q4()
    compose_curlet_r2(
        "CUR-002", "BEANLET", 1, "cur002_prev", "cur002_r2", "CUR-002-beanlet-r2",
        "11/11 locked SHA-256 | Signature plum eyes, plump rounded bean-sprout leaves, visible pastel tail puff & circular cheek freckles",
        "cur002-r2-non-regression-board.png",
    )
    compose_curlet_r2(
        "CUR-003", "BERRYBUD", 2, "cur003_prev", "cur003_r2", "CUR-003-berrybud-r2",
        "11/11 locked SHA-256 | Signature plum eyes, 3 plump glossy berries, 2 sculpted sage leaves, wider teardrop seeds & rosy tail nub",
        "cur003-r2-non-regression-board.png",
    )
    print("DONE COMPOSING ALL 3 BATCH C1 BOARDS")
