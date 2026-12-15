"""Compose a clean side-by-side Reference vs 3D Source comparison sheet (system Python + Pillow).

Usage:
  python tools/assets/_compose_sheet.py <species> <ref_filename> <title> <subtitle>
"""
import os
import shutil
import sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ART_DIR = r"C:\Users\phcar\.gemini\antigravity\brain\802acf07-4c7c-4c26-97f5-18adf10092e7"


def load_font(sz, bold=False):
    cands = (
        [r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf"]
        if bold
        else [r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\arial.ttf"]
    )
    for p in cands:
        if os.path.exists(p):
            return ImageFont.truetype(p, sz)
    return ImageFont.load_default()


def fit_contain(im, box_w, box_h, bg=(253, 245, 235)):
    scale = min(box_w / im.width, box_h / im.height)
    nw, nh = int(im.width * scale), int(im.height * scale)
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
    out = Image.new("RGB", (box_w, box_h), bg)
    out.paste(resized, ((box_w - nw) // 2, (box_h - nh) // 2))
    return out


def main():
    species, ref_fn, title, subtitle = sys.argv[1:5]
    ref_path = os.path.join(ROOT, "assets", "references", "mons", ref_fn)
    pdir = os.path.join(ROOT, "assets", "creature", species, "previews")

    W, H = 1800, 1280
    canvas = Image.new("RGB", (W, H), (249, 245, 239))
    d = ImageDraw.Draw(canvas)
    ink = (59, 44, 64)
    muted = (118, 106, 126)

    d.text((64, 34), title, fill=ink, font=load_font(32, True))
    d.text((64, 76), subtitle, fill=muted, font=load_font(18))

    top_y = 128
    box_w, box_h = 740, 620
    gap = 64
    x_ref = (W - (2 * box_w + gap)) // 2
    x_tq = x_ref + box_w + gap

    ref = fit_contain(Image.open(ref_path).convert("RGB"), box_w, box_h)
    tq = fit_contain(Image.open(os.path.join(pdir, f"{species}-render-three-quarter.png")).convert("RGB"), box_w, box_h)

    for x, im, lbl in (
        (x_ref, ref, f"USER REFERENCE ({ref_fn})"),
        (x_tq, tq, "3D SOURCE RENDER — Three-Quarter (Cycles, Blender 5.3)"),
    ):
        d.rounded_rectangle([x - 8, top_y - 8, x + box_w + 8, top_y + box_h + 8], radius=16, fill=(255, 255, 255), outline=(228, 218, 204), width=2)
        canvas.paste(im, (x, top_y))
        d.text((x, top_y + box_h + 14), lbl, fill=ink, font=load_font(18, True))

    bot_y = 824
    sm = 360
    sm_gap = 60
    bx0 = (W - (3 * sm + 2 * sm_gap)) // 2
    for i, (suffix, lbl) in enumerate((("front", "FRONT (+Z runtime)"), ("side", "SIDE (+X runtime)"), ("rear", "REAR (-Z runtime)"))):
        x = bx0 + i * (sm + sm_gap)
        im = fit_contain(Image.open(os.path.join(pdir, f"{species}-render-{suffix}.png")).convert("RGB"), sm, sm)
        d.rounded_rectangle([x - 6, bot_y - 6, x + sm + 6, bot_y + sm + 6], radius=14, fill=(255, 255, 255), outline=(228, 218, 204), width=2)
        canvas.paste(im, (x, bot_y))
        d.text((x, bot_y + sm + 12), lbl, fill=muted, font=load_font(16))

    out = os.path.join(pdir, f"{species}-reference-vs-3d.png")
    canvas.save(out, "PNG")
    if os.path.isdir(ART_DIR):
        shutil.copy2(out, os.path.join(ART_DIR, f"{species}-reference-vs-3d.png"))
    print("Saved:", out, os.path.getsize(out), "bytes")


if __name__ == "__main__":
    main()
