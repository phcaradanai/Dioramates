"""Compose Dioramates A02 Batch 01 — Curlet Collection 3D review boards & individual sheets.

Outputs:
  - assets/creature/collection-boards/curlet/curlet-collection-board-3d.png (2048x1365)
  - assets/creature/collection-boards/curlet/curlet-collection-board-comparison.png (2048x1365)
  - assets/creature/collection-boards/curlet/curlet-modular-parts-sheet.png (2000x980)
  - assets/creature/variants/curlet/<id>-<slug>/previews/<id>-reference-vs-3d.png (1800x1240)
  - assets/creature/variants/curlet/<id>-<slug>/previews/<id>-desktop-size.png (420x220)
"""
import json
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
REF_BOARD = os.path.join(ROOT, "assets", "references", "mons", "Curlet", "Curlet Botanical Collection Catalog.png")
REPORT_PATH = os.path.join(ROOT, "assets", "creature", "variants", "curlet", "curlet-a02-qa-report.json")
KHRONOS_PATH = os.path.join(ROOT, "assets", "creature", "variants", "curlet", "curlet-a02-khronos-report.json")
BOARDS_DIR = os.path.join(ROOT, "assets", "creature", "collection-boards", "curlet")

RARITY_COLORS = {
    "common": ((166, 166, 162), (255, 255, 255)),
    "uncommon": ((139, 179, 102), (255, 255, 255)),
    "rare": ((104, 163, 214), (255, 255, 255)),
    "epic": ((178, 132, 212), (255, 255, 255)),
    "legendary": ((240, 198, 102), (76, 54, 24)),
}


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


def hex_rgb(h):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def fit_contain(im, w, h, bg=(253, 245, 235)):
    scale = min(w / im.width, h / im.height)
    nw, nh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
    r = im.resize((nw, nh), Image.Resampling.LANCZOS)
    out = Image.new("RGB", (w, h), bg)
    out.paste(r, ((w - nw) // 2, (h - nh) // 2))
    return out


def draw_centered_text(d, cx, y, text, font, fill):
    bb = d.textbbox((0, 0), text, font=font)
    d.text((cx - (bb[2] - bb[0]) // 2, y), text, font=font, fill=fill)


def crop_ref_card(ref_board, idx):
    # Curlet Botanical Collection Catalog.png is 1536x1024, 2x5 grid below header
    row = idx // 5
    col = idx % 5
    x0 = 20 + col * 299
    x1 = x0 + 295
    if row == 0:
        y0, y1 = 165, 580
    else:
        y0, y1 = 588, 1002
    return ref_board.crop((x0, y0, x1, y1))


def compose_collection_board(variants):
    W, H = 2048, 1365
    canvas = Image.new("RGB", (W, H), (250, 246, 240))
    d = ImageDraw.Draw(canvas)
    ink = (79, 60, 52)
    muted = (128, 112, 102)

    draw_centered_text(d, W // 2, 26, "DIORAMATES — CURLET COLLECTION (3D SOURCE RENDERS)", load_font(44, True), ink)
    draw_centered_text(d, W // 2, 84, "BODY FORM 01  —  10 NATIVE MODULAR VARIANTS  •  A02 BATCH 01  •  PROVISIONAL (CYCLES, BLENDER 5.3)", load_font(20, True), muted)

    margin_x = 32
    gap_x = 16
    top_y = 148
    gap_y = 20
    cw = (W - 2 * margin_x - 4 * gap_x) // 5
    ch = (H - top_y - 34 - gap_y) // 2

    f_id = load_font(18, True)
    f_name = load_font(24, True)
    f_rar = load_font(15, True)
    f_hex = load_font(13, True)

    for idx, v in enumerate(variants):
        row = idx // 5
        col = idx % 5
        x = margin_x + col * (cw + gap_x)
        y = top_y + row * (ch + gap_y)

        d.rounded_rectangle([x, y, x + cw, y + ch], radius=18, fill=(255, 253, 249), outline=(228, 218, 206), width=2)
        tq_path = os.path.join(ROOT, v["renders"]["three-quarter"])
        im = fit_contain(Image.open(tq_path).convert("RGB"), cw - 20, 345, bg=(253, 245, 235))
        canvas.paste(im, (x + 10, y + 10))

        cx = x + cw // 2
        draw_centered_text(d, cx, y + 362, v["id"], f_id, muted)
        draw_centered_text(d, cx, y + 386, v["name"].upper(), f_name, ink)

        rbg, rfg = RARITY_COLORS[v["rarity"]]
        bw = 136
        d.rounded_rectangle([cx - bw // 2, y + 422, cx + bw // 2, y + 450], radius=14, fill=rbg)
        draw_centered_text(d, cx, y + 426, v["rarity"].upper(), f_rar, rfg)

        # 4 swatches + HEX labels
        sw = 56
        sgap = 22
        sx0 = cx - (4 * sw + 3 * sgap) // 2
        for si, hx in enumerate(v["palette"][:4]):
            sx = sx0 + si * (sw + sgap)
            d.rounded_rectangle([sx, y + 468, sx + sw, y + 510], radius=10, fill=hex_rgb(hx), outline=(218, 208, 198), width=1)
            draw_centered_text(d, sx + sw // 2, y + 518, hx, f_hex, ink)

        meta_txt = f"{v['total_tris']:,} tris  •  {v['bounds']['height_cm']} cm"
        draw_centered_text(d, cx, y + 548, meta_txt, load_font(13), muted)

    out = os.path.join(BOARDS_DIR, "curlet-collection-board-3d.png")
    canvas.save(out, "PNG")
    print("Saved:", out, os.path.getsize(out))
    return canvas


def compose_board_comparison(ref_board, board_3d):
    W, H = 2048, 1520
    canvas = Image.new("RGB", (W, H), (246, 241, 234))
    d = ImageDraw.Draw(canvas)
    ink = (64, 48, 42)
    d.text((36, 18), "CURLET A02 BOARD COMPARISON — TOP: USER REFERENCE  |  BOTTOM: ACTUAL 3D SOURCE RENDERS", font=load_font(26, True), fill=ink)
    top_im = fit_contain(ref_board, W - 48, 700, bg=(246, 241, 234))
    bot_im = fit_contain(board_3d, W - 48, 700, bg=(246, 241, 234))
    canvas.paste(top_im, (24, 68))
    canvas.paste(bot_im, (24, 792))
    out = os.path.join(BOARDS_DIR, "curlet-collection-board-comparison.png")
    canvas.save(out, "PNG")
    print("Saved:", out, os.path.getsize(out))


def compose_parts_sheet(report):
    raw_p = os.path.join(ROOT, report["parts_showcase_raw"])
    raw = Image.open(raw_p).convert("RGB")
    W, H = 2000, 980
    canvas = Image.new("RGB", (W, H), (250, 244, 236))
    d = ImageDraw.Draw(canvas)
    ink = (64, 48, 42)
    muted = (120, 106, 98)
    d.text((40, 24), "CURLET A02 — MODULAR ANATOMY PARTS LIBRARY (17 STANDALONE .BLEND / .GLB)", font=load_font(28, True), fill=ink)
    d.text((40, 62), "Top row: 10 reusable crown modules  •  Bottom row: 4 side appendages + 3 custom tail modules (reuses curlet-hero.glb body/feet/puff tail)", font=load_font(17), fill=muted)
    canvas.paste(fit_contain(raw, W - 40, 820, bg=(250, 244, 236)), (20, 104))
    d.text((40, 936), "Top: fiddlehead_curl | bean_sprout | berry_cluster | four_leaf_clover | five_petal_bloom | frost_crystals | mushroom_cap | amber_horns_leaf | crescent_moon | aurora_crystal_lotus", font=load_font(14, True), fill=muted)
    out = os.path.join(BOARDS_DIR, "curlet-modular-parts-sheet.png")
    canvas.save(out, "PNG")
    print("Saved:", out, os.path.getsize(out))


def compose_individual_sheet(idx, v, ref_board, khronos_map):
    vid = v["id"]
    prev_dir = os.path.dirname(os.path.join(ROOT, v["renders"]["three-quarter"]))
    ref_crop = crop_ref_card(ref_board, idx)
    tq = Image.open(os.path.join(ROOT, v["renders"]["three-quarter"])).convert("RGB")
    fr = Image.open(os.path.join(ROOT, v["renders"]["front"])).convert("RGB")
    sd = Image.open(os.path.join(ROOT, v["renders"]["side"])).convert("RGB")
    rr = Image.open(os.path.join(ROOT, v["renders"]["rear"])).convert("RGB")

    # Desktop-size readability strip (64px, 96px, 128px)
    ds = Image.new("RGB", (420, 200), (249, 245, 239))
    dd = ImageDraw.Draw(ds)
    dd.text((16, 10), f"{vid} DESKTOP READABILITY", font=load_font(15, True), fill=(64, 48, 42))
    xx = 18
    for sz in (64, 96, 128):
        thumb = fit_contain(tq, sz, sz, bg=(253, 245, 235))
        ds.paste(thumb, (xx, 44 + (128 - sz)))
        dd.text((xx + sz // 2 - 14, 176), f"{sz}px", font=load_font(12), fill=(120, 106, 98))
        xx += sz + 26
    ds_out = os.path.join(prev_dir, f"{vid}-desktop-size.png")
    ds.save(ds_out, "PNG")

    W, H = 1800, 1240
    canvas = Image.new("RGB", (W, H), (249, 245, 239))
    d = ImageDraw.Draw(canvas)
    ink = (64, 48, 42)
    muted = (120, 106, 98)

    kh = khronos_map.get(vid, {})
    qa_str = "PASS" if v["qa_pass"] else f"FAIL ({len(v['qa_errors'])})"
    kh_str = f"{kh.get('errors', '?')} err / {kh.get('warnings', '?')} warn" if kh else "n/a"
    d.text((54, 28), f"{vid} — {v['name'].upper()}  [{v['rarity'].upper()}]", font=load_font(32, True), fill=ink)
    d.text((54, 70), f"Tris: {v['total_tris']:,}  •  Dims: {v['bounds']['width_cm']}×{v['bounds']['height_cm']}×{v['bounds']['depth_cm']} cm  •  qa_check: {qa_str}  •  Khronos: {kh_str}", font=load_font(18), fill=muted)

    # Top row: Reference tile vs 3D Three-Quarter
    for x, im, lbl in (
        (54, fit_contain(ref_crop, 780, 620, bg=(255, 253, 249)), "USER REFERENCE TILE (Curlet Botanical Collection Catalog.png)"),
        (966, fit_contain(tq, 780, 620, bg=(253, 245, 235)), "3D SOURCE RENDER — Three-Quarter (Cycles, Blender 5.3)"),
    ):
        d.rounded_rectangle([x - 6, 114, x + 786, 746], radius=16, fill=(255, 255, 255), outline=(228, 218, 204), width=2)
        canvas.paste(im, (x, 120))
        d.text((x, 754), lbl, font=load_font(16, True), fill=ink)

    # Bottom row: Front, Side, Rear + Desktop Readability + Palette Swatches
    for i, (im, lbl) in enumerate(((fr, "FRONT (+Z)"), (sd, "SIDE (+X)"), (rr, "REAR (-Z)"))):
        x = 54 + i * 336
        d.rounded_rectangle([x - 4, 804, x + 314, 1122], radius=12, fill=(255, 255, 255), outline=(228, 218, 204), width=2)
        canvas.paste(fit_contain(im, 310, 310, bg=(253, 245, 235)), (x, 808))
        d.text((x, 1130), lbl, font=load_font(15, True), fill=muted)

    # Desktop strip & swatches
    d.rounded_rectangle([1076, 804, 1510, 1018], radius=12, fill=(255, 255, 255), outline=(228, 218, 204), width=2)
    canvas.paste(ds, (1083, 811))

    sx = 1084
    for hx in v["palette"][:4]:
        d.rounded_rectangle([sx, 1036, sx + 92, 1086], radius=10, fill=hex_rgb(hx), outline=(218, 208, 198), width=1)
        d.text((sx + 10, 1094), hx, font=load_font(15, True), fill=ink)
        sx += 108

    out = os.path.join(prev_dir, f"{vid}-reference-vs-3d.png")
    canvas.save(out, "PNG")
    print("Saved:", out)


def main():
    os.makedirs(BOARDS_DIR, exist_ok=True)
    with open(REPORT_PATH, "r", encoding="utf-8") as fh:
        report = json.load(fh)
    khronos_map = {}
    if os.path.exists(KHRONOS_PATH):
        with open(KHRONOS_PATH, "r", encoding="utf-8") as fh:
            kh = json.load(fh)
            for item in kh.get("variants", []):
                khronos_map[item["id"]] = item

    ref_board = Image.open(REF_BOARD).convert("RGB")
    board_3d = compose_collection_board(report["variants"])
    compose_board_comparison(ref_board, board_3d)
    compose_parts_sheet(report)
    for idx, v in enumerate(report["variants"]):
        compose_individual_sheet(idx, v, ref_board, khronos_map)


if __name__ == "__main__":
    main()
