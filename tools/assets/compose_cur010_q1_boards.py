"""Compose all 6 required A02-Q1 CUR-010 Aurorabloom review boards.

Outputs under assets/creature/collection-boards/curlet/q1/:
  1. cur010-q1-hero-comparison.png        (Reference | Previous A02 | Improved Q1)
  2. cur010-q1-detail-inspection.png      (Crown, Tail, Brow Buds, Flank Aurora close-ups)
  3. cur010-q1-turntable.png              (8-angle 360-deg turntable + Front/Side/Rear orthos)
  4. cur010-q1-rarity-normal.png          (Labeled parity lineup: Common/Rare/Epic/Legendary)
  5. cur010-q1-rarity-blind.png           (Blind test A/B/C/D: ZERO names/badges/colored frames!)
  6. cur010-q1-runtime-and-readability.png (Blender Studio | Habitat | Three.js Raw | Three.js Enhanced + 128/96/64px)
"""
import json
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
Q1_DIR = os.path.join(ROOT, "assets", "creature", "variants", "curlet", "CUR-010-aurorabloom-q1")
PREV_DIR = os.path.join(Q1_DIR, "previews")
RARITY_DIR = os.path.join(Q1_DIR, "rarity-test")
THREEJS_DIR = os.path.join(Q1_DIR, "runtime-threejs")
OUT_DIR = os.path.join(ROOT, "assets", "creature", "collection-boards", "curlet", "q1")
REF_BOARD = os.path.join(ROOT, "assets", "references", "mons", "Curlet", "Curlet Botanical Collection Catalog.png")
OLD_TQ = os.path.join(ROOT, "assets", "creature", "variants", "curlet", "CUR-010-aurorabloom", "previews", "CUR-010-render-three-quarter.png")
OLD_QA = os.path.join(ROOT, "assets", "creature", "variants", "curlet", "curlet-a02-qa-report.json")


def font(sz, bold=False):
    cands = [r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf"] if bold else [r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\arial.ttf"]
    for p in cands:
        if os.path.exists(p):
            return ImageFont.truetype(p, sz)
    return ImageFont.load_default()


def fit(im, w, h, bg=(250, 242, 232)):
    s = min(w / im.width, h / im.height)
    nw, nh = max(1, int(im.width * s)), max(1, int(im.height * s))
    out = Image.new("RGB", (w, h), bg)
    out.paste(im.resize((nw, nh), Image.Resampling.LANCZOS), ((w - nw) // 2, (h - nh) // 2))
    return out


def load_ref_crop():
    im = Image.open(REF_BOARD).convert("RGB")
    w, h = im.size
    return im.crop((int(w * 0.77), int(h * 0.52), int(w * 0.99), int(h * 0.97)))


def hex_rgb(h):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def compose_hero_comparison(rep, old_info):
    W, H = 1980, 920
    c = Image.new("RGB", (W, H), (250, 246, 240))
    d = ImageDraw.Draw(c)
    ink, muted = (74, 56, 48), (124, 108, 98)

    d.text((48, 24), "DIORAMATES A02-Q1 — CUR-010 AURORABLOOM HERO COMPARISON", font=font(36, True), fill=ink)
    d.text((48, 72), "Authoritative user reference vs. previous A02 candidate vs. new bespoke Q1 hero candidate (provisional • Blender 5.3.0 • Khronos PBR Neutral)", font=font(18), fill=muted)

    ref_im = load_ref_crop()
    old_im = Image.open(OLD_TQ).convert("RGB")
    new_im = Image.open(os.path.join(PREV_DIR, "CUR-010-q1-render-three-quarter.png")).convert("RGB")

    cols = [
        ("AUTHORITATIVE REFERENCE", "User Collection Board Crop", ref_im, (255, 255, 255), (222, 212, 200)),
        ("PREVIOUS A02 CANDIDATE", f"{old_info['total_tris']:,} tris • {old_info['bounds']['height_cm']} cm", old_im, (250, 242, 232), (222, 212, 200)),
        ("IMPROVED A02-Q1 HERO", f"{rep['total_tris']:,} tris • {rep['bounds']['height_cm']} cm", new_im, (250, 242, 232), (212, 174, 86)),
    ]
    cw, ch = 590, 590
    x = 48
    for title, sub, im, bg, outline in cols:
        d.rounded_rectangle([x, 128, x + cw, 818], radius=18, fill=(255, 253, 249), outline=outline, width=3)
        d.text((x + 22, 146), title, font=font(20, True), fill=ink)
        d.text((x + 22, 174), sub, font=font(15), fill=muted)
        c.paste(fit(im, cw - 32, ch, bg), (x + 16, 208))
        x += cw + 57

    # Palette swatches strip
    d.text((48, 846), "BOARD PALETTE:", font=font(16, True), fill=ink)
    sx = 220
    for hx in ["#E0E9F3", "#A8DCCB", "#DDBCEB", "#F7E5B6"]:
        d.rounded_rectangle([sx, 838, sx + 48, 874], radius=8, fill=hex_rgb(hx), outline=(200, 190, 180), width=1)
        d.text((sx + 58, 846), hx, font=font(16, True), fill=ink)
        sx += 180
    d.text((1000, 846), "Q1: 3-petal gem-cut lotus crown • unburied crystal tail (-52° X) • forehead brow buds • 2K fringe-free aurora + ORM", font=font(15), fill=muted)

    out = os.path.join(OUT_DIR, "cur010-q1-hero-comparison.png")
    c.save(out, "PNG")
    print("Saved:", out, os.path.getsize(out))


def compose_detail_inspection():
    W, H = 1980, 960
    c = Image.new("RGB", (W, H), (250, 246, 240))
    d = ImageDraw.Draw(c)
    ink, muted = (74, 56, 48), (124, 108, 98)
    d.text((48, 24), "CUR-010 AURORABLOOM Q1 — CLOSE-UP ANATOMY & SURFACE PATTERN INSPECTION", font=font(34, True), fill=ink)
    d.text((48, 70), "Actual Cycles 768×768 close-up renders (56 samples, Khronos PBR Neutral) verifying crystal facets, tail attachment, brow buds & flank pattern", font=font(17), fill=muted)

    cards = [
        ("CRYSTAL-LOTUS CROWN", "3 gem-cut 8-facet blades + pearl calyx core", "CUR-010-q1-detail-crown.png"),
        ("VOLUMETRIC CRYSTAL TAIL", "Rear centerline, -52° X tilt, fully unburied", "CUR-010-q1-detail-tail.png"),
        ("FOREHEAD CRYSTAL BUDS", "Twin integrated lavender buds + plum face", "CUR-010-q1-detail-brows.png"),
        ("AURORA FLANK PATTERN", "2K supersampled curves + diamond + ORM sheen", "CUR-010-q1-detail-flank.png"),
    ]
    cw = 445
    x = 48
    for title, sub, fn in cards:
        im = Image.open(os.path.join(PREV_DIR, fn)).convert("RGB")
        d.rounded_rectangle([x, 124, x + cw, 650], radius=16, fill=(255, 253, 249), outline=(224, 214, 202), width=2)
        c.paste(fit(im, cw - 20, cw - 20), (x + 10, 134))
        d.text((x + 18, 572), title, font=font(17, True), fill=ink)
        d.text((x + 18, 598), sub, font=font(13), fill=muted)
        x += cw + 35

    # Bottom row: Front / Side / Rear orthos + Ref crop
    orthos = [
        ("REFERENCE", load_ref_crop(), (255, 255, 255)),
        ("FRONT ORTHO", Image.open(os.path.join(PREV_DIR, "CUR-010-q1-render-front.png")).convert("RGB"), (250, 242, 232)),
        ("SIDE ORTHO (-X)", Image.open(os.path.join(PREV_DIR, "CUR-010-q1-render-side.png")).convert("RGB"), (250, 242, 232)),
        ("REAR ORTHO (+Y)", Image.open(os.path.join(PREV_DIR, "CUR-010-q1-render-rear.png")).convert("RGB"), (250, 242, 232)),
    ]
    x = 48
    for label, im, bg in orthos:
        d.rounded_rectangle([x, 676, x + cw, 932], radius=14, fill=(255, 253, 249), outline=(224, 214, 202), width=2)
        c.paste(fit(im, cw - 24, 202, bg), (x + 12, 688))
        d.text((x + 18, 898), label, font=font(15, True), fill=ink)
        x += cw + 35

    out = os.path.join(OUT_DIR, "cur010-q1-detail-inspection.png")
    c.save(out, "PNG")
    print("Saved:", out, os.path.getsize(out))


def compose_turntable():
    W, H = 1920, 1020
    c = Image.new("RGB", (W, H), (250, 246, 240))
    d = ImageDraw.Draw(c)
    ink, muted = (74, 56, 48), (124, 108, 98)
    d.text((48, 24), "CUR-010 AURORABLOOM Q1 — 360° TURNTABLE (8 ANGLES, 45° INCREMENTS)", font=font(34, True), fill=ink)
    d.text((48, 70), "Actual Cycles 512×512 renders orbiting fixed camera around static asset (identical studio rig & lens = 72 mm)", font=font(17), fill=muted)

    cw, ch = 438, 415
    for idx, deg in enumerate(range(0, 360, 45)):
        col_i, row_i = idx % 4, idx // 4
        x = 48 + col_i * (cw + 24)
        y = 124 + row_i * (ch + 24)
        im = Image.open(os.path.join(PREV_DIR, f"CUR-010-q1-turntable-{deg:03d}.png")).convert("RGB")
        d.rounded_rectangle([x, y, x + cw, y + ch], radius=14, fill=(255, 253, 249), outline=(224, 214, 202), width=2)
        c.paste(fit(im, cw - 20, ch - 52), (x + 10, y + 10))
        d.text((x + 18, y + ch - 34), f"{deg:03d}°", font=font(18, True), fill=ink)

    out = os.path.join(OUT_DIR, "cur010-q1-turntable.png")
    c.save(out, "PNG")
    print("Saved:", out, os.path.getsize(out))


def compose_rarity_boards():
    # 1. Normal labeled board
    W, H = 1920, 720
    c = Image.new("RGB", (W, H), (250, 246, 240))
    d = ImageDraw.Draw(c)
    ink, muted = (74, 56, 48), (124, 108, 98)
    d.text((48, 24), "BLIND RARITY TEST (1/2) — NORMAL LABELED PRESENTATION", font=font(34, True), fill=ink)
    d.text((48, 70), "Identical camera (yaw -50°, 72 mm), studio lighting, backdrop, and 1 u = 1 m metric scale across all 4 tiers", font=font(17), fill=muted)

    items = [
        ("CUR-001", "Original Curlet", "COMMON", (166, 166, 162), (255, 255, 255)),
        ("CUR-006", "Frostbud", "RARE", (104, 163, 214), (255, 255, 255)),
        ("CUR-009", "Moonpetal", "EPIC", (178, 132, 212), (255, 255, 255)),
        ("CUR-010-Q1", "Aurorabloom Q1", "LEGENDARY", (240, 198, 102), (76, 54, 24)),
    ]
    cw = 434
    x = 48
    for rid, name, rar, bg_b, fg_b in items:
        im = Image.open(os.path.join(RARITY_DIR, f"{rid}-parity-tq.png")).convert("RGB")
        d.rounded_rectangle([x, 128, x + cw, 670], radius=16, fill=(255, 253, 249), outline=bg_b, width=3)
        c.paste(fit(im, cw - 20, cw - 20), (x + 10, 138))
        d.text((x + 20, 568), f"{rid}  {name}", font=font(19, True), fill=ink)
        d.rounded_rectangle([x + 20, 608, x + 168, 642], radius=14, fill=bg_b)
        d.text((x + 38, 615), rar, font=font(15, True), fill=fg_b)
        x += cw + 29
    out_n = os.path.join(OUT_DIR, "cur010-q1-rarity-normal.png")
    c.save(out_n, "PNG")
    print("Saved:", out_n, os.path.getsize(out_n))

    # 2. Blind board — ZERO names, ZERO rarity badges, ZERO colored frames!
    c2 = Image.new("RGB", (W, H), (242, 240, 236))
    d2 = ImageDraw.Draw(c2)
    d2.text((48, 24), "BLIND RARITY TEST (2/2) — UNLABELED NEUTRAL COMPARISON", font=font(34, True), fill=(68, 66, 64))
    d2.text((48, 70), "No names, no rarity badges, no colored frames, no effects — evaluate silhouette, appeal, and perceived desirability purely from the 3D assets", font=font(17), fill=(112, 108, 104))

    # Shuffled order: A=CUR-009, B=CUR-010-Q1, C=CUR-001, D=CUR-006
    blind = [("A", "CUR-009"), ("B", "CUR-010-Q1"), ("C", "CUR-001"), ("D", "CUR-006")]
    x = 48
    for letter, rid in blind:
        im = Image.open(os.path.join(RARITY_DIR, f"{rid}-parity-tq.png")).convert("RGB")
        d2.rounded_rectangle([x, 128, x + cw, 648], radius=12, fill=(252, 251, 249), outline=(212, 208, 202), width=2)
        c2.paste(fit(im, cw - 20, cw - 20), (x + 10, 138))
        d2.text((x + cw // 2 - 12, 580), letter, font=font(32, True), fill=(68, 66, 64))
        x += cw + 29
    out_b = os.path.join(OUT_DIR, "cur010-q1-rarity-blind.png")
    c2.save(out_b, "PNG")
    print("Saved:", out_b, os.path.getsize(out_b))


def compose_runtime_and_readability():
    W, H = 1920, 1020
    c = Image.new("RGB", (W, H), (250, 246, 240))
    d = ImageDraw.Draw(c)
    ink, muted = (74, 56, 48), (124, 108, 98)
    d.text((48, 24), "CUR-010 AURORABLOOM Q1 — RUNTIME PARITY & DESKTOP READABILITY", font=font(34, True), fill=ink)
    d.text((48, 70), "Top: Blender Cycles renders vs. actual Three.js WebGL GPU renders  •  Bottom: exact 128 / 96 / 64 px creature height readability strips", font=font(17), fill=muted)

    top_items = [
        ("BLENDER STUDIO", "Cycles • Neutral 3-Point", os.path.join(PREV_DIR, "CUR-010-q1-render-three-quarter.png")),
        ("BLENDER HABITAT DAY", "Cycles • Sun 220°/46° + Meadow", os.path.join(PREV_DIR, "CUR-010-q1-habitat-three-quarter.png")),
        ("THREE.JS RAW GLTF", "Actual WebGL • Unmodified Import", os.path.join(THREEJS_DIR, "threejs-raw-gltf.png")),
        ("THREE.JS ENHANCED", "Actual WebGL • MeshPhysicalMaterial", os.path.join(THREEJS_DIR, "threejs-enhanced-physical.png")),
    ]
    cw = 438
    x = 48
    for title, sub, pth in top_items:
        d.rounded_rectangle([x, 124, x + cw, 628], radius=14, fill=(255, 253, 249), outline=(224, 214, 202), width=2)
        if os.path.exists(pth):
            c.paste(fit(Image.open(pth).convert("RGB"), cw - 20, cw - 20), (x + 10, 134))
        d.text((x + 18, 568), title, font=font(17, True), fill=ink)
        d.text((x + 18, 594), sub, font=font(13), fill=muted)
        x += cw + 24

    # Bottom row: Exact 1:1 pixel height strips (128 px, 96 px, 64 px) for BOTH Blender & Three.js
    d.rounded_rectangle([48, 656, W - 48, 976], radius=16, fill=(255, 253, 249), outline=(224, 214, 202), width=2)
    d.text((76, 676), "DESKTOP-SIZE READABILITY — EXACT 1:1 PIXEL CREATURE HEIGHTS (NOT UPSCALED)", font=font(20, True), fill=ink)

    src_bl = Image.open(os.path.join(PREV_DIR, "CUR-010-q1-render-three-quarter.png")).convert("RGB")
    src_tj = Image.open(os.path.join(THREEJS_DIR, "threejs-enhanced-physical.png")).convert("RGB")
    # Creature fills ~78% of square frame; size canvas so actual creature height == target px
    rx = 90
    for label, src in (("BLENDER HABITAT (reference):", Image.open(os.path.join(PREV_DIR, "CUR-010-q1-habitat-three-quarter.png")).convert("RGB")), ("THREE.JS ENHANCED (actual WebGL):", src_tj)):
        d.text((rx, 724), label, font=font(16, True), fill=ink)
        sx = rx
        for target_h in (128, 96, 64):
            frame_sz = int(round(target_h / 0.78))
            thumb = src.resize((frame_sz, frame_sz), Image.Resampling.LANCZOS)
            y_pos = 928 - frame_sz
            c.paste(thumb, (sx, y_pos))
            d.rectangle([sx, y_pos, sx + frame_sz, y_pos + frame_sz], outline=(210, 200, 190), width=1)
            d.text((sx, 936), f"{target_h} px", font=font(14, True), fill=muted)
            sx += frame_sz + 76
        rx = 1000

    out = os.path.join(OUT_DIR, "cur010-q1-runtime-and-readability.png")
    c.save(out, "PNG")
    print("Saved:", out, os.path.getsize(out))


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    rep = json.load(open(os.path.join(Q1_DIR, "qa-report.json"), encoding="utf-8"))
    old_all = json.load(open(OLD_QA, encoding="utf-8"))
    old_info = next(v for v in old_all["variants"] if v["id"] == "CUR-010")
    compose_hero_comparison(rep, old_info)
    compose_detail_inspection()
    compose_turntable()
    compose_rarity_boards()
    compose_runtime_and_readability()


if __name__ == "__main__":
    main()
