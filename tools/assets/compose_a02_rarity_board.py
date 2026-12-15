"""Compose Consolidated A02 Rarity Comparison Board from ALL 7 rendered families (60 native variants)."""
import json
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FAMILIES = ["curlet", "pipkin", "puddlim", "cinderpuff", "nimbus", "noctule", "grubbin"]
RARITIES = ["common", "uncommon", "rare", "epic", "legendary"]
RARITY_BADGE = {
    "common": ((166, 166, 162), (255, 255, 255)),
    "uncommon": ((139, 179, 102), (255, 255, 255)),
    "rare": ((104, 163, 214), (255, 255, 255)),
    "epic": ((178, 132, 212), (255, 255, 255)),
    "legendary": ((240, 198, 102), (76, 54, 24)),
}


def load_font(sz, bold=False):
    cands = [r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf"] if bold else [r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\arial.ttf"]
    for p in cands:
        if os.path.exists(p):
            return ImageFont.truetype(p, sz)
    return ImageFont.load_default()


def fit(im, w, h):
    s = min(w / im.width, h / im.height)
    nw, nh = max(1, int(im.width * s)), max(1, int(im.height * s))
    out = Image.new("RGB", (w, h), (250, 242, 232))
    out.paste(im.resize((nw, nh), Image.Resampling.LANCZOS), ((w - nw) // 2, (h - nh) // 2))
    return out


def main():
    by_rarity = {r: [] for r in RARITIES}
    for fam in FAMILIES:
        rep = json.load(open(os.path.join(ROOT, f"assets/creature/variants/{fam}/{fam}-a02-qa-report.json"), encoding="utf-8"))
        # Pick 1 representative per rarity per family (the last one or first one)
        seen = {}
        for v in rep["variants"]:
            seen[v["rarity"]] = v
        for r in RARITIES:
            if r in seen:
                by_rarity[r].append((fam, seen[r]))

    W, H = 2160, 1520
    canvas = Image.new("RGB", (W, H), (250, 246, 240))
    d = ImageDraw.Draw(canvas)
    ink, muted = (79, 60, 52), (128, 112, 102)
    d.text((48, 24), "DIORAMATES A02 — CONSOLIDATED RARITY COMPARISON (ALL 7 BODY FAMILIES)", font=load_font(40, True), fill=ink)
    d.text((48, 76), "Representative actual 3D source render per family & rarity tier (60 native variants total: Common 21 • Uncommon 14 • Rare 10 • Epic 8 • Legendary 7)", font=load_font(19), fill=muted)

    y = 128
    row_h = 268
    for r in RARITIES:
        bg, fg = RARITY_BADGE[r]
        d.rounded_rectangle([40, y + 84, 198, y + 124], radius=18, fill=bg)
        d.text((64, y + 92), r.upper(), font=load_font(18, True), fill=fg)
        x = 220
        cw = 262
        for fam, v in by_rarity[r]:
            d.rounded_rectangle([x, y, x + cw, y + row_h - 14], radius=14, fill=(255, 253, 249), outline=(228, 218, 206), width=2)
            im = fit(Image.open(os.path.join(ROOT, v["renders"]["three-quarter"])).convert("RGB"), cw - 16, 188)
            canvas.paste(im, (x + 8, y + 8))
            d.text((x + 14, y + 202), f"{v['id']}  {v['name']}", font=load_font(15, True), fill=ink)
            d.text((x + 14, y + 224), f"{v['total_tris']:,} tris • {v['bounds']['height_cm']} cm", font=load_font(12), fill=muted)
            x += cw + 14
        y += row_h

    out = os.path.join(ROOT, "assets/creature/collection-boards/a02-rarity-comparison-board.png")
    canvas.save(out, "PNG")
    print("Saved:", out, os.path.getsize(out))


if __name__ == "__main__":
    main()
