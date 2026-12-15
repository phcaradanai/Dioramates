"""Parameterized A02 Collection Board, Comparison, Parts Sheet & Individual Sheet Composer.

Usage:
  python tools/assets/compose_a02_family.py <family>
"""
import json
import os
import sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))

FAMILY_LAYOUT = {
    "curlet":     dict(cols=5, rows=2, ref="Curlet/Curlet Botanical Collection Catalog.png",        y0=165, y1=580, y2=588, y3=1002, x0=20,  step_x=299, cw_ref=295, form="01", title="CURLET"),
    "pipkin":     dict(cols=3, rows=3, ref="Pipkin/Pastel Pipkin Collection Catalog.png",           y0=164, y1=438, y2=446, y3=720,  x0=20,  step_x=498, cw_ref=492, form="02", title="PIPKIN", y4=728, y5=1002),
    "puddlim":    dict(cols=3, rows=3, ref="Puddlim/Puddlim Collection Creature Sheet.png",         y0=164, y1=438, y2=446, y3=720,  x0=20,  step_x=498, cw_ref=492, form="03", title="PUDDLIM", y4=728, y5=1002),
    "cinderpuff": dict(cols=4, rows=2, ref="Cinderpuff/Cinderpuff Collection Character Catalog.png",y0=160, y1=578, y2=586, y3=1002, x0=20,  step_x=374, cw_ref=368, form="04", title="CINDERPUFF"),
    "nimbus":     dict(cols=4, rows=2, ref="Nimbus/Nimbus Collection Mascot Catalog.png",           y0=160, y1=578, y2=586, y3=1002, x0=20,  step_x=374, cw_ref=368, form="05", title="NIMBUS"),
    "noctule":    dict(cols=4, rows=2, ref="Noctule/Noctule Collection Creature Catalog.png",       y0=160, y1=578, y2=586, y3=1002, x0=20,  step_x=374, cw_ref=368, form="06", title="NOCTULE"),
    "grubbin":    dict(cols=4, rows=2, ref="Grubbin/Grubbin Collection Catalog Poster.png",         y0=160, y1=578, y2=586, y3=1002, x0=20,  step_x=374, cw_ref=368, form="07", title="GRUBBIN"),
}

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
    if len(h) != 6:
        return (180, 180, 180)
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def fit_contain(im, w, h, bg=(250, 242, 232)):
    scale = min(w / im.width, h / im.height)
    nw, nh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
    r = im.resize((nw, nh), Image.Resampling.LANCZOS)
    out = Image.new("RGB", (w, h), bg)
    out.paste(r, ((w - nw) // 2, (h - nh) // 2))
    return out


def draw_centered(d, cx, y, text, font, fill):
    bb = d.textbbox((0, 0), text, font=font)
    d.text((cx - (bb[2] - bb[0]) // 2, y), text, font=font, fill=fill)


def crop_ref_card(ref_board, cfg, idx):
    cols = cfg["cols"]
    r, c = divmod(idx, cols)
    x0 = cfg["x0"] + c * cfg["step_x"]
    x1 = x0 + cfg["cw_ref"]
    if r == 0:
        y0, y1 = cfg["y0"], cfg["y1"]
    elif r == 1:
        y0, y1 = cfg["y2"], cfg["y3"]
    else:
        y0, y1 = cfg["y4"], cfg["y5"]
    return ref_board.crop((x0, y0, min(ref_board.width, x1), min(ref_board.height, y1)))


def compose_board(family, cfg, variants, boards_dir):
    cols, rows = cfg["cols"], cfg["rows"]
    W, H = 2048, 1365
    canvas = Image.new("RGB", (W, H), (250, 246, 240))
    d = ImageDraw.Draw(canvas)
    ink, muted = (79, 60, 52), (128, 112, 102)
    draw_centered(d, W // 2, 24, f"DIORAMATES — {cfg['title']} COLLECTION (3D SOURCE RENDERS)", load_font(44, True), ink)
    draw_centered(d, W // 2, 82, f"BODY FORM {cfg['form']}  —  {len(variants)} NATIVE MODULAR VARIANTS  •  A02 PROVISIONAL (CYCLES, BLENDER 5.3)", load_font(20, True), muted)

    mx, gx, ty, gy = 30, 16, 140, 16
    cw = (W - 2 * mx - (cols - 1) * gx) // cols
    ch = (H - ty - 26 - (rows - 1) * gy) // rows

    for idx, v in enumerate(variants):
        r, c = divmod(idx, cols)
        x = mx + c * (cw + gx)
        y = ty + r * (ch + gy)
        d.rounded_rectangle([x, y, x + cw, y + ch], radius=16, fill=(255, 253, 249), outline=(228, 218, 206), width=2)
        tq = Image.open(os.path.join(ROOT, v["renders"]["three-quarter"])).convert("RGB")
        if rows == 3:
            # Horizontal card layout for 3x3 boards (matches Pipkin/Puddlim boards!)
            im = fit_contain(tq, int(cw * 0.54), ch - 20)
            canvas.paste(im, (x + 10, y + 10))
            tx = x + int(cw * 0.56) + 8
            d.text((tx, y + 18), v["id"], font=load_font(16, True), fill=muted)
            d.text((tx, y + 40), v["name"].upper(), font=load_font(22, True), fill=ink)
            rbg, rfg = RARITY_COLORS[v["rarity"]]
            d.rounded_rectangle([tx, y + 74, tx + 132, y + 100], radius=13, fill=rbg)
            draw_centered(d, tx + 66, y + 78, v["rarity"].upper(), load_font(13, True), rfg)
            sy = y + 118
            for hx in v["palette"][:4]:
                d.rounded_rectangle([tx, sy, tx + 54, sy + 28], radius=8, fill=hex_rgb(hx), outline=(218, 208, 198), width=1)
                d.text((tx + 64, sy + 4), hx, font=load_font(15, True), fill=ink)
                sy += 36
            d.text((tx, y + ch - 34), f"{v['total_tris']:,} tris • {v['bounds']['height_cm']} cm", font=load_font(13), fill=muted)
        else:
            img_h = ch - 210
            im = fit_contain(tq, cw - 20, img_h)
            canvas.paste(im, (x + 10, y + 10))
            cx = x + cw // 2
            draw_centered(d, cx, y + img_h + 18, v["id"], load_font(17, True), muted)
            draw_centered(d, cx, y + img_h + 40, v["name"].upper(), load_font(22, True), ink)
            rbg, rfg = RARITY_COLORS[v["rarity"]]
            d.rounded_rectangle([cx - 66, y + img_h + 74, cx + 66, y + img_h + 100], radius=13, fill=rbg)
            draw_centered(d, cx, y + img_h + 78, v["rarity"].upper(), load_font(14, True), rfg)
            sw = 52 if cols == 5 else 62
            sg = 18 if cols == 5 else 24
            sx0 = cx - (4 * sw + 3 * sg) // 2
            for si, hx in enumerate(v["palette"][:4]):
                sx = sx0 + si * (sw + sg)
                d.rounded_rectangle([sx, y + img_h + 116, sx + sw, y + img_h + 152], radius=8, fill=hex_rgb(hx), outline=(218, 208, 198), width=1)
                draw_centered(d, sx + sw // 2, y + img_h + 158, hx, load_font(12, True), ink)
            draw_centered(d, cx, y + ch - 26, f"{v['total_tris']:,} tris  •  {v['bounds']['height_cm']} cm", load_font(13), muted)

    out = os.path.join(boards_dir, f"{family}-collection-board-3d.png")
    canvas.save(out, "PNG")
    print("Saved:", out, os.path.getsize(out))
    return canvas


def compose_comparison(family, cfg, ref_board, board_3d, boards_dir):
    W, H = 2048, 1520
    canvas = Image.new("RGB", (W, H), (246, 241, 234))
    d = ImageDraw.Draw(canvas)
    d.text((36, 18), f"{cfg['title']} A02 BOARD COMPARISON — TOP: USER REFERENCE  |  BOTTOM: ACTUAL 3D SOURCE RENDERS", font=load_font(26, True), fill=(64, 48, 42))
    canvas.paste(fit_contain(ref_board, W - 48, 700, bg=(246, 241, 234)), (24, 68))
    canvas.paste(fit_contain(board_3d, W - 48, 700, bg=(246, 241, 234)), (24, 792))
    out = os.path.join(boards_dir, f"{family}-collection-board-comparison.png")
    canvas.save(out, "PNG")
    print("Saved:", out, os.path.getsize(out))


def compose_parts_sheet(family, cfg, report, boards_dir):
    raw_p = os.path.join(ROOT, report["parts_showcase_raw"])
    raw = Image.open(raw_p).convert("RGB")
    W, H = 2000, 960
    canvas = Image.new("RGB", (W, H), (250, 242, 232))
    d = ImageDraw.Draw(canvas)
    d.text((40, 22), f"{cfg['title']} A02 — MODULAR ANATOMY PARTS LIBRARY ({len(report['parts'])} STANDALONE .BLEND / .GLB)", font=load_font(27, True), fill=(64, 48, 42))
    names = " | ".join(p["name"] for p in report["parts"])
    d.text((40, 60), f"Reuses frozen A01 {family}-source.glb base body & feet (immutable)", font=load_font(16), fill=(120, 106, 98))
    canvas.paste(fit_contain(raw, W - 40, 810, bg=(250, 242, 232)), (20, 96))
    d.text((40, 920), names[:180], font=load_font(13, True), fill=(120, 106, 98))
    out = os.path.join(boards_dir, f"{family}-modular-parts-sheet.png")
    canvas.save(out, "PNG")
    print("Saved:", out, os.path.getsize(out))


def compose_individual(idx, v, ref_board, cfg, khronos_map):
    vid = v["id"]
    prev_dir = os.path.dirname(os.path.join(ROOT, v["renders"]["three-quarter"]))
    tq = Image.open(os.path.join(ROOT, v["renders"]["three-quarter"])).convert("RGB")
    fr = Image.open(os.path.join(ROOT, v["renders"]["front"])).convert("RGB")
    sd = Image.open(os.path.join(ROOT, v["renders"]["side"])).convert("RGB")
    rr = Image.open(os.path.join(ROOT, v["renders"]["rear"])).convert("RGB")

    ds = Image.new("RGB", (420, 200), (249, 245, 239))
    dd = ImageDraw.Draw(ds)
    dd.text((16, 10), f"{vid} DESKTOP READABILITY", font=load_font(15, True), fill=(64, 48, 42))
    xx = 18
    for sz in (64, 96, 128):
        ds.paste(fit_contain(tq, sz, sz), (xx, 44 + (128 - sz)))
        dd.text((xx + sz // 2 - 14, 176), f"{sz}px", font=load_font(12), fill=(120, 106, 98))
        xx += sz + 26
    ds.save(os.path.join(prev_dir, f"{vid}-desktop-size.png"), "PNG")

    W, H = 1800, 1240
    canvas = Image.new("RGB", (W, H), (249, 245, 239))
    d = ImageDraw.Draw(canvas)
    ink, muted = (64, 48, 42), (120, 106, 98)
    kh = khronos_map.get(vid, {})
    qa_str = "PASS" if v["qa_pass"] else f"FAIL ({len(v['qa_errors'])})"
    kh_str = f"{kh.get('errors', '?')} err / {kh.get('warnings', '?')} warn" if kh else "n/a"
    d.text((54, 28), f"{vid} — {v['name'].upper()}  [{v['rarity'].upper()}]", font=load_font(32, True), fill=ink)
    d.text((54, 70), f"Tris: {v['total_tris']:,}  •  Dims: {v['bounds']['width_cm']}×{v['bounds']['height_cm']}×{v['bounds']['depth_cm']} cm  •  qa_check: {qa_str}  •  Khronos: {kh_str}", font=load_font(18), fill=muted)

    ref_crop = crop_ref_card(ref_board, cfg, idx)
    for x, im, lbl in (
        (54, fit_contain(ref_crop, 780, 620, bg=(255, 253, 249)), f"USER REFERENCE TILE ({os.path.basename(cfg['ref'])})"),
        (966, fit_contain(tq, 780, 620), "3D SOURCE RENDER — Three-Quarter (Cycles, Blender 5.3)"),
    ):
        d.rounded_rectangle([x - 6, 114, x + 786, 746], radius=16, fill=(255, 255, 255), outline=(228, 218, 204), width=2)
        canvas.paste(im, (x, 120))
        d.text((x, 754), lbl, font=load_font(16, True), fill=ink)

    for i, (im, lbl) in enumerate(((fr, "FRONT (+Z)"), (sd, "SIDE (+X)"), (rr, "REAR (-Z)"))):
        x = 54 + i * 336
        d.rounded_rectangle([x - 4, 804, x + 314, 1122], radius=12, fill=(255, 255, 255), outline=(228, 218, 204), width=2)
        canvas.paste(fit_contain(im, 310, 310), (x, 808))
        d.text((x, 1130), lbl, font=load_font(15, True), fill=muted)

    d.rounded_rectangle([1076, 804, 1510, 1018], radius=12, fill=(255, 255, 255), outline=(228, 218, 204), width=2)
    canvas.paste(ds, (1083, 811))
    sx = 1084
    for hx in v["palette"][:4]:
        d.rounded_rectangle([sx, 1036, sx + 92, 1086], radius=10, fill=hex_rgb(hx), outline=(218, 208, 198), width=1)
        d.text((sx + 10, 1094), hx, font=load_font(15, True), fill=ink)
        sx += 108
    out = os.path.join(prev_dir, f"{vid}-reference-vs-3d.png")
    canvas.save(out, "PNG")


def main():
    family = sys.argv[1]
    cfg = FAMILY_LAYOUT[family]
    boards_dir = os.path.join(ROOT, "assets", "creature", "collection-boards", family)
    os.makedirs(boards_dir, exist_ok=True)
    report = json.load(open(os.path.join(ROOT, "assets", "creature", "variants", family, f"{family}-a02-qa-report.json"), encoding="utf-8"))
    kh_p = os.path.join(ROOT, "assets", "creature", "variants", family, f"{family}-a02-khronos-report.json")
    kh_map = {x["id"]: x for x in json.load(open(kh_p, encoding="utf-8")).get("variants", [])} if os.path.exists(kh_p) else {}
    ref_board = Image.open(os.path.join(ROOT, "assets", "references", "mons", cfg["ref"])).convert("RGB")
    b3d = compose_board(family, cfg, report["variants"], boards_dir)
    compose_comparison(family, cfg, ref_board, b3d, boards_dir)
    compose_parts_sheet(family, cfg, report, boards_dir)
    for idx, v in enumerate(report["variants"]):
        compose_individual(idx, v, ref_board, cfg, kh_map)
    print(f"Composed {len(report['variants'])} individual sheets for {family}.")


if __name__ == "__main__":
    main()
