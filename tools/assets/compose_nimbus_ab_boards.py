"""Compose side-by-side Nimbus Approach A vs Approach B comparison boards."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
PREV = ROOT / "assets" / "creature" / "nimbus" / "recovery" / "previews"
REF = ROOT / "assets" / "references" / "mons" / "Cute Chibi Cloud with Rosy Cheeks.png"


def load_font(size: int, bold: bool = False):
    cands = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for c in cands:
        if Path(c).exists():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def fit_box(path: Path, tw: int, th: int, bg=(243, 239, 232)) -> Image.Image:
    im = Image.open(path).convert("RGB")
    scale = min(tw / im.width, th / im.height)
    nw, nh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    c = Image.new("RGB", (tw, th), bg)
    c.paste(im, ((tw - nw) // 2, (th - nh) // 2))
    return c


def compose_color():
    W, H = 2240, 1080
    canvas = Image.new("RGB", (W, H), (245, 241, 235))
    d = ImageDraw.Draw(canvas)
    d.text((48, 30), "NIMBUS RECOVERY BENCHMARK · APPROACH A vs. APPROACH B (FULL COLOR)", fill=(48, 39, 46), font=load_font(30, True))
    d.text((48, 72), "Matched 85 mm camera · Khronos PBR Neutral · Identical shared eyes, smile, flush cheeks, feet & textures · Body topology is the sole variable", fill=(108, 96, 102), font=load_font(17))

    cols = [
        ("AUTHORITATIVE REFERENCE", "Cute Chibi Cloud with Rosy Cheeks.png\n5 distinct plump cumulus lobes", REF, None),
        ("OLD A01 BASELINE (8daa085)", "80.0 x 38.0 x 55.0 cm · Decimated tris\n3 bumpy lobes + mouth coplanar pairs", PREV / "cmp_old_a01_color_34.png", PREV / "cmp_old_a01_color_side.png"),
        ("APPROACH A: METABALL + QUADRIFLOW", "73.8 x 29.6 x 50.9 cm · 12,384 tris\nVoxel remesh + sculpt_ops + Quadriflow", PREV / "cmp_approach_a_color_34.png", PREV / "cmp_approach_a_color_side.png"),
        ("APPROACH B: QUAD CAGE + SUBSURF", "75.8 x 48.4 x 61.0 cm · 13,604 tris\nSmooth-max 5-lobe cage + Catmull-Clark", PREV / "cmp_approach_b_color_34.png", PREV / "cmp_approach_b_color_side.png"),
    ]
    cw, gap, x0, y0 = 520, 22, 48, 122
    for i, (title, sub, p34, pside) in enumerate(cols):
        x = x0 + i * (cw + gap)
        d.rounded_rectangle([x, y0, x + cw, y0 + 908], radius=14, fill=(255, 253, 250), outline=(218, 210, 200), width=2)
        d.text((x + 16, y0 + 14), title, fill=(48, 39, 46), font=load_font(18, True))
        d.multiline_text((x + 16, y0 + 44), sub, fill=(104, 94, 100), font=load_font(14), spacing=4)
        canvas.paste(fit_box(p34, cw - 32, 380, bg=(248, 243, 237)), (x + 16, y0 + 96))
        d.text((x + 24, y0 + 104), "3/4 MATCHED", fill=(90, 82, 86), font=load_font(13, True))
        if pside is not None:
            canvas.paste(fit_box(pside, cw - 32, 380, bg=(242, 237, 230)), (x + 16, y0 + 494))
            d.text((x + 24, y0 + 502), "SIDE (+X) DEPTH", fill=(90, 82, 86), font=load_font(13, True))
        else:
            d.rounded_rectangle([x + 16, y0 + 494, x + cw - 16, y0 + 874], radius=10, fill=(250, 245, 238), outline=(228, 220, 210))
            d.multiline_text((x + 36, y0 + 560),
                "Reference Measurement Contract:\n\n"
                "• 3/4 silhouette W/H: 1.298\n"
                "• 5 distinct cumulus lobes:\n"
                "  1 broad rounded upper dome\n"
                "  2 mid-shoulder puffs\n"
                "  2 wide lower outer flanks\n"
                "• Lush pillowy front-to-back depth\n"
                "• Crisp yet soft organic valleys\n"
                "• Creamy white -> ice -> sky blue\n"
                "• Flush coral cheeks & glossy eyes\n"
                "• Grounded plump sky-blue feet",
                fill=(78, 68, 74), font=load_font(16), spacing=6)

    out = PREV / "nimbus-approach-a-vs-b.png"
    canvas.save(out)
    print(f"WROTE {out}")


def compose_clay():
    W, H = 1920, 1020
    canvas = Image.new("RGB", (W, H), (235, 235, 238))
    d = ImageDraw.Draw(canvas)
    d.text((48, 30), "NIMBUS RECOVERY · NEUTRAL MATTE CLAY COMPARISON", fill=(38, 38, 42), font=load_font(30, True))
    d.text((48, 72), "50% grey dielectric clay · Strong side contrast · Pure silhouette, organic valley articulation & front-to-back volume (zero color/texture bias)", fill=(92, 92, 98), font=load_font(17))

    cols = [
        ("OLD A01 NIMBUS", "Flat 38 cm depth · lumpy 3-lobe decimated mesh", PREV / "cmp_old_a01_clay_34.png", PREV / "cmp_old_a01_clay_side.png"),
        ("APPROACH A (METABALL + QUADRIFLOW)", "29.6 cm depth · crisp lobes but shallow thickness", PREV / "cmp_approach_a_clay_34.png", PREV / "cmp_approach_a_clay_side.png"),
        ("APPROACH B (QUAD CAGE + SUBSURF)", "48.4 cm lush depth · 5 plump lobes + soft valleys", PREV / "cmp_approach_b_clay_34.png", PREV / "cmp_approach_b_clay_side.png"),
    ]
    cw, gap, x0, y0 = 592, 24, 48, 122
    for i, (title, sub, p34, pside) in enumerate(cols):
        x = x0 + i * (cw + gap)
        d.rounded_rectangle([x, y0, x + cw, y0 + 850], radius=14, fill=(246, 246, 248), outline=(202, 202, 208), width=2)
        d.text((x + 18, y0 + 14), title, fill=(38, 38, 42), font=load_font(19, True))
        d.text((x + 18, y0 + 44), sub, fill=(92, 92, 98), font=load_font(14))
        canvas.paste(fit_box(p34, cw - 32, 365, bg=(195, 195, 200)), (x + 16, y0 + 80))
        d.text((x + 24, y0 + 88), "CLAY 3/4", fill=(50, 50, 55), font=load_font(13, True))
        canvas.paste(fit_box(pside, cw - 32, 365, bg=(195, 195, 200)), (x + 16, y0 + 462))
        d.text((x + 24, y0 + 470), "CLAY SIDE (+X)", fill=(50, 50, 55), font=load_font(13, True))

    out = PREV / "nimbus-recovery-clay-ab.png"
    canvas.save(out)
    print(f"WROTE {out}")


if __name__ == "__main__":
    compose_color()
    compose_clay()
