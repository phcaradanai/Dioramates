"""Compose all 6 required A02-Q2 CUR-010 Aurorabloom Absolute Visual Fidelity review boards."""
import json
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
Q2_DIR = os.path.join(ROOT, "assets", "creature", "variants", "curlet", "CUR-010-aurorabloom-q2")
PREV_DIR = os.path.join(Q2_DIR, "previews")
RARITY_DIR = os.path.join(Q2_DIR, "rarity-test")
THREEJS_DIR = os.path.join(Q2_DIR, "runtime-threejs")
OUT_DIR = os.path.join(ROOT, "assets", "creature", "collection-boards", "curlet", "q2")
REF_BOARD = os.path.join(ROOT, "assets", "references", "mons", "Curlet", "Curlet Botanical Collection Catalog.png")
Q1_TQ = os.path.join(ROOT, "assets", "creature", "variants", "curlet", "CUR-010-aurorabloom-q1", "previews", "CUR-010-q1-render-three-quarter.png")
Q1_QA = os.path.join(ROOT, "assets", "creature", "variants", "curlet", "CUR-010-aurorabloom-q1", "qa-report.json")


def font(sz, bold=False):
    cands = [r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf"] if bold else [r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\arial.ttf"]
    for p in cands:
        if os.path.exists(p):
            return ImageFont.truetype(p, sz)
    return ImageFont.load_default()


def fit(im, w, h, bg=(253, 246, 238)):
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


def compose_ref_matched(rep, q1_rep):
    W, H = 1980, 920
    c = Image.new("RGB", (W, H), (250, 246, 240))
    d = ImageDraw.Draw(c)
    ink, muted = (74, 56, 48), (124, 108, 98)

    d.text((48, 24), "DIORAMATES A02-Q2 — CUR-010 AURORABLOOM ABSOLUTE FIDELITY COMPARISON", font=font(34, True), fill=ink)
    d.text((48, 70), "Reference-matched camera (yaw -52°, el 14°, 65 mm) • Authoritative Reference vs. Q1 Candidate (unapproved) vs. Q2 Curved-Opal SubSurf Hero", font=font(17), fill=muted)

    ref_im = load_ref_crop()
    q1_im = Image.open(Q1_TQ).convert("RGB")
    q2_im = Image.open(os.path.join(PREV_DIR, "CUR-010-q2-ref-matched.png")).convert("RGB")

    cols = [
        ("AUTHORITATIVE REFERENCE", "User Collection Board Crop", ref_im, (255, 255, 255), (222, 212, 200)),
        ("Q1 CANDIDATE (UNAPPROVED)", f"Faceted shard approach • {q1_rep['total_tris']:,} tris", q1_im, (250, 242, 232), (222, 212, 200)),
        ("Q2 NEW HERO CANDIDATE", f"Curved-spine SubSurf opal • {rep['total_tris']:,} tris • {rep['bounds']['height_cm']} cm", q2_im, (253, 246, 238), (212, 174, 86)),
    ]
    cw, ch = 590, 590
    x = 48
    for title, sub, im, bg, outline in cols:
        d.rounded_rectangle([x, 128, x + cw, 818], radius=18, fill=(255, 253, 249), outline=outline, width=3)
        d.text((x + 22, 146), title, font=font(20, True), fill=ink)
        d.text((x + 22, 174), sub, font=font(14), fill=muted)
        c.paste(fit(im, cw - 32, ch, bg), (x + 16, 208))
        x += cw + 57

    d.text((48, 846), "BOARD PALETTE:", font=font(16, True), fill=ink)
    sx = 220
    for hx in ["#E0E9F3", "#A8DCCB", "#DDBCEB", "#F7E5B6"]:
        d.rounded_rectangle([sx, 838, sx + 48, 874], radius=8, fill=hex_rgb(hx), outline=(200, 190, 180), width=1)
        d.text((sx + 58, 846), hx, font=font(16, True), fill=ink)
        sx += 180
    d.text((980, 846), "Q2: Mochi-orb body • curved opal lotus petals (SubSurf + crease) • upward-curving tail • painted UV eyes • airbrushed blush", font=font(14), fill=muted)

    out = os.path.join(OUT_DIR, "cur010-q2-reference-matched.png")
    c.save(out, "PNG")
    print("Saved:", out, os.path.getsize(out))


def compose_detail_inspection():
    W, H = 1980, 960
    c = Image.new("RGB", (W, H), (250, 246, 240))
    d = ImageDraw.Draw(c)
    ink, muted = (74, 56, 48), (124, 108, 98)
    d.text((48, 24), "CUR-010 AURORABLOOM Q2 — CLOSE-UP ANATOMY & SURFACE PATTERN INSPECTION", font=font(34, True), fill=ink)
    d.text((48, 70), "Actual Cycles 768×768 close-up renders (56 samples, Khronos PBR Neutral) verifying curved-opal petals, upward-curved tail, brow buds & S-wave aurora", font=font(17), fill=muted)

    cards = [
        ("CURVED CRYSTAL-LOTUS CROWN", "SubSurf L2 + 0.68 crease + milky opal SSS", "CUR-010-q2-detail-crown.png"),
        ("UPWARD-CURVING CRYSTAL TAIL", "Large volumetric curved opal leaf, rear center", "CUR-010-q2-detail-tail.png"),
        ("CHUBBY FOREHEAD BROW BUDS", "Wide 1:1 gem buds seated deep in forehead dome", "CUR-010-q2-detail-brows.png"),
        ("S-WAVE AURORA & BLUSH", "2K diagonal upward-forward ribbons + airbrushed blush", "CUR-010-q2-detail-flank.png"),
    ]
    cw = 445
    x = 48
    for title, sub, fn in cards:
        im = Image.open(os.path.join(PREV_DIR, fn)).convert("RGB")
        d.rounded_rectangle([x, 124, x + cw, 650], radius=16, fill=(255, 253, 249), outline=(224, 214, 202), width=2)
        c.paste(fit(im, cw - 20, cw - 20), (x + 10, 134))
        d.text((x + 18, 572), title, font=font(16, True), fill=ink)
        d.text((x + 18, 598), sub, font=font(12), fill=muted)
        x += cw + 35

    orthos = [
        ("REFERENCE", load_ref_crop(), (255, 255, 255)),
        ("FRONT ORTHO", Image.open(os.path.join(PREV_DIR, "CUR-010-q2-render-front.png")).convert("RGB"), (253, 246, 238)),
        ("SIDE ORTHO (-X)", Image.open(os.path.join(PREV_DIR, "CUR-010-q2-render-side.png")).convert("RGB"), (253, 246, 238)),
        ("REAR ORTHO (+Y)", Image.open(os.path.join(PREV_DIR, "CUR-010-q2-render-rear.png")).convert("RGB"), (253, 246, 238)),
    ]
    x = 48
    for label, im, bg in orthos:
        d.rounded_rectangle([x, 676, x + cw, 932], radius=14, fill=(255, 253, 249), outline=(224, 214, 202), width=2)
        c.paste(fit(im, cw - 24, 202, bg), (x + 12, 688))
        d.text((x + 18, 898), label, font=font(15, True), fill=ink)
        x += cw + 35

    out = os.path.join(OUT_DIR, "cur010-q2-detail-inspection.png")
    c.save(out, "PNG")
    print("Saved:", out, os.path.getsize(out))


def compose_turntable():
    W, H = 1920, 1020
    c = Image.new("RGB", (W, H), (250, 246, 240))
    d = ImageDraw.Draw(c)
    ink, muted = (74, 56, 48), (124, 108, 98)
    d.text((48, 24), "CUR-010 AURORABLOOM Q2 — 360° TURNTABLE (8 ANGLES, 45° INCREMENTS)", font=font(34, True), fill=ink)
    d.text((48, 70), "Actual Cycles 512×512 renders orbiting fixed camera around static asset (identical warm studio rig & lens = 68 mm)", font=font(17), fill=muted)

    cw, ch = 438, 415
    for idx, deg in enumerate(range(0, 360, 45)):
        col_i, row_i = idx % 4, idx // 4
        x = 48 + col_i * (cw + 24)
        y = 124 + row_i * (ch + 24)
        im = Image.open(os.path.join(PREV_DIR, f"CUR-010-q2-turntable-{deg:03d}.png")).convert("RGB")
        d.rounded_rectangle([x, y, x + cw, y + ch], radius=14, fill=(255, 253, 249), outline=(224, 214, 202), width=2)
        c.paste(fit(im, cw - 20, ch - 52), (x + 10, y + 10))
        d.text((x + 18, y + ch - 34), f"{deg:03d}°", font=font(18, True), fill=ink)

    out = os.path.join(OUT_DIR, "cur010-q2-turntable.png")
    c.save(out, "PNG")
    print("Saved:", out, os.path.getsize(out))


def compose_rarity_boards():
    W, H = 1920, 720
    c = Image.new("RGB", (W, H), (250, 246, 240))
    d = ImageDraw.Draw(c)
    ink, muted = (74, 56, 48), (124, 108, 98)
    d.text((48, 24), "BLIND RARITY TEST (1/2) — NORMAL LABELED PRESENTATION (Q2)", font=font(34, True), fill=ink)
    d.text((48, 70), "Identical camera (yaw -52°, el 14°, 65 mm), warm studio lighting, backdrop, and 1 u = 1 m metric scale across all 4 tiers", font=font(17), fill=muted)

    items = [
        ("CUR-001", "Original Curlet", "COMMON", (166, 166, 162), (255, 255, 255)),
        ("CUR-006", "Frostbud", "RARE", (104, 163, 214), (255, 255, 255)),
        ("CUR-009", "Moonpetal", "EPIC", (178, 132, 212), (255, 255, 255)),
        ("CUR-010-Q2", "Aurorabloom Q2", "LEGENDARY", (240, 198, 102), (76, 54, 24)),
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
    out_n = os.path.join(OUT_DIR, "cur010-q2-rarity-normal.png")
    c.save(out_n, "PNG")
    print("Saved:", out_n, os.path.getsize(out_n))

    c2 = Image.new("RGB", (W, H), (242, 240, 236))
    d2 = ImageDraw.Draw(c2)
    d2.text((48, 24), "BLIND RARITY TEST (2/2) — UNLABELED NEUTRAL COMPARISON (Q2)", font=font(34, True), fill=(68, 66, 64))
    d2.text((48, 70), "No names, no rarity badges, no colored frames, no effects — evaluate silhouette, appeal, and perceived desirability purely from the 3D assets", font=font(17), fill=(112, 108, 104))

    blind = [("A", "CUR-006"), ("B", "CUR-001"), ("C", "CUR-010-Q2"), ("D", "CUR-009")]
    x = 48
    for letter, rid in blind:
        im = Image.open(os.path.join(RARITY_DIR, f"{rid}-parity-tq.png")).convert("RGB")
        d2.rounded_rectangle([x, 128, x + cw, 648], radius=12, fill=(252, 251, 249), outline=(212, 208, 202), width=2)
        c2.paste(fit(im, cw - 20, cw - 20), (x + 10, 138))
        d2.text((x + cw // 2 - 12, 580), letter, font=font(32, True), fill=(68, 66, 64))
        x += cw + 29
    out_b = os.path.join(OUT_DIR, "cur010-q2-rarity-blind.png")
    c2.save(out_b, "PNG")
    print("Saved:", out_b, os.path.getsize(out_b))


def compose_runtime_and_readability():
    W, H = 1920, 1020
    c = Image.new("RGB", (W, H), (250, 246, 240))
    d = ImageDraw.Draw(c)
    ink, muted = (74, 56, 48), (124, 108, 98)
    d.text((48, 24), "CUR-010 AURORABLOOM Q2 — RUNTIME PARITY & DESKTOP READABILITY", font=font(34, True), fill=ink)
    d.text((48, 70), "Top: Blender Cycles renders vs. actual Three.js WebGL2 GPU renders  •  Bottom: exact 128 / 96 / 64 px creature height readability strips", font=font(17), fill=muted)

    top_items = [
        ("BLENDER REF-MATCHED", "Cycles • Warm Cream Studio", os.path.join(PREV_DIR, "CUR-010-q2-ref-matched.png")),
        ("BLENDER HABITAT DAY", "Cycles • Sun 220°/46° + Meadow", os.path.join(PREV_DIR, "CUR-010-q2-habitat-three-quarter.png")),
        ("THREE.JS RAW GLTF", "Actual WebGL2 • Unmodified Import", os.path.join(THREEJS_DIR, "threejs-raw-gltf.png")),
        ("THREE.JS ENHANCED", "Actual WebGL2 • MeshPhysicalMaterial", os.path.join(THREEJS_DIR, "threejs-enhanced-physical.png")),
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

    d.rounded_rectangle([48, 656, W - 48, 976], radius=16, fill=(255, 253, 249), outline=(224, 214, 202), width=2)
    d.text((76, 676), "DESKTOP-SIZE READABILITY — EXACT 1:1 PIXEL CREATURE HEIGHTS (NOT UPSCALED)", font=font(20, True), fill=ink)

    rx = 90
    for label, src in (
        ("BLENDER HABITAT (reference):", Image.open(os.path.join(PREV_DIR, "CUR-010-q2-habitat-three-quarter.png")).convert("RGB")),
        ("THREE.JS ENHANCED (actual WebGL2):", Image.open(os.path.join(THREEJS_DIR, "threejs-enhanced-physical.png")).convert("RGB")),
    ):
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

    out = os.path.join(OUT_DIR, "cur010-q2-runtime-and-readability.png")
    c.save(out, "PNG")
    print("Saved:", out, os.path.getsize(out))


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    rep = json.load(open(os.path.join(Q2_DIR, "qa-report.json"), encoding="utf-8"))
    q1_rep = json.load(open(Q1_QA, encoding="utf-8"))
    compose_ref_matched(rep, q1_rep)
    compose_detail_inspection()
    compose_turntable()
    compose_rarity_boards()
    compose_runtime_and_readability()


if __name__ == "__main__":
    main()
