"""Compose A02 Seven-Legendary Before-and-After Comparison Board.

Shows all 7 P0 Legendary variants side-by-side:
  Column 1: Authoritative User Reference Crop
  Column 2: BEFORE 3D Render (pre-fidelity-pass snapshot)
  Column 3: AFTER 3D Render (post-fidelity-pass actual Cycles render)
"""
import json
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BEFORE_DIR = r"C:\Users\phcar\.gemini\antigravity\brain\802acf07-4c7c-4c26-97f5-18adf10092e7\scratch\before_legendaries"
OUT_PATH = os.path.join(ROOT, "assets", "creature", "collection-boards", "a02-seven-legendaries-before-after.png")

SPECS = [
    ("curlet", "CUR-010", "Aurorabloom", "assets/references/mons/Curlet/Curlet Botanical Collection Catalog.png", (0.72, 0.56, 0.96, 0.96), "7-petal crystal-lotus cup + visible rear-left crystal tail + richer aurora ribbons"),
    ("pipkin", "PIP-009", "Celestip", "assets/references/mons/Pipkin/Pastel Pipkin Collection Catalog.png", (0.64, 0.56, 0.96, 0.95), "Large beveled crystal ears + visible crystal-plume tail + chest flower & flank star"),
    ("puddlim", "PUD-009", "Pearlescent", "assets/references/mons/Puddlim/Puddlim Collection Creature Sheet.png", (0.64, 0.56, 0.96, 0.95), "7-rib iridescent seashell tail (unburied!) + pearl fins + clean stripe-free gradient"),
    ("cinderpuff", "CIN-008", "Solstice", "assets/references/mons/Cinderpuff/Cinderpuff Collection Character Catalog.png", (0.72, 0.53, 0.96, 0.93), "3-ribbon flowing flame mane + curved gold horns + visible luminous flame tail"),
    ("nimbus", "NIM-008", "Nebuloom", "assets/references/mons/Nimbus/Nimbus Collection Mascot Catalog.png", (0.72, 0.53, 0.96, 0.93), "Low spiral nebula crown + twin crystal shoulder clusters + comet tail & swirl"),
    ("noctule", "NOC-008", "Nyxora", "assets/references/mons/Noctule/Noctule Collection Creature Catalog.png", (0.72, 0.53, 0.96, 0.93), "Rounded double-lobe butterfly crystal wings + curved horns + forehead star"),
    ("grubbin", "GRU-008", "Royal Amber", "assets/references/mons/Grubbin/Grubbin Collection Catalog Poster.png", (0.72, 0.53, 0.96, 0.93), "5-blade amber mineral fan halo + plump star nose + organic vine filigree"),
]


def load_font(sz, bold=False):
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


def main():
    W = 1660
    HEADER_H = 128
    ROW_H = 310
    H = HEADER_H + len(SPECS) * ROW_H + 36
    canvas = Image.new("RGB", (W, H), (250, 246, 240))
    d = ImageDraw.Draw(canvas)
    ink, muted, gold = (79, 60, 52), (120, 104, 94), (240, 198, 102)

    d.text((44, 22), "DIORAMATES A02 — SEVEN LEGENDARY VARIANTS: BEFORE vs. AFTER FIDELITY PASS", font=load_font(34, True), fill=ink)
    d.text((44, 70), "Actual Cycles 3D source renders compared against authoritative user reference boards (all provisional • Blender 5.3.0 • Khronos PBR Neutral)", font=load_font(17), fill=muted)

    # Column headers
    col_x = [400, 790, 1180]
    col_w = 356
    for cx, label in zip(col_x, ("USER REFERENCE", "BEFORE (INITIAL A02)", "AFTER (FIDELITY PASS)")):
        d.text((cx + col_w // 2 - 90, 102), label, font=load_font(14, True), fill=ink)

    y = HEADER_H
    for fam, vid, name, ref_rel, crop_box, summary in SPECS:
        rep_p = os.path.join(ROOT, f"assets/creature/variants/{fam}/{fam}-a02-qa-report.json")
        rep = json.load(open(rep_p, encoding="utf-8"))
        vinfo = next(v for v in rep["variants"] if v["id"] == vid)

        d.rounded_rectangle([32, y + 6, W - 32, y + ROW_H - 10], radius=16, fill=(255, 253, 249), outline=(228, 218, 206), width=2)
        d.rounded_rectangle([54, y + 32, 196, y + 62], radius=14, fill=gold)
        d.text((76, y + 38), "LEGENDARY", font=load_font(13, True), fill=(76, 54, 24))
        d.text((54, y + 76), f"{vid}", font=load_font(22, True), fill=ink)
        d.text((54, y + 106), f"{name}", font=load_font(24, True), fill=ink)
        d.text((54, y + 140), f"Family: {fam.title()}", font=load_font(15), fill=muted)
        d.text((54, y + 164), f"{vinfo['total_tris']:,} tris • {vinfo['bounds']['height_cm']} cm", font=load_font(15, True), fill=ink)
        # Wrap summary text
        words = summary.split()
        lines, cur = [], ""
        for w in words:
            if len(cur) + len(w) + 1 > 34:
                lines.append(cur)
                cur = w
            else:
                cur = (cur + " " + w).strip()
        if cur:
            lines.append(cur)
        ly = y + 198
        for ln in lines[:4]:
            d.text((54, ly), ln, font=load_font(13), fill=muted)
            ly += 18

        # 1. Reference crop
        ref_im = Image.open(os.path.join(ROOT, ref_rel)).convert("RGB")
        x0, y0, x1, y1 = crop_box
        crop = ref_im.crop((int(ref_im.width * x0), int(ref_im.height * y0), int(ref_im.width * x1), int(ref_im.height * y1)))
        canvas.paste(fit(crop, col_w, ROW_H - 36, (255, 255, 255)), (col_x[0], y + 18))

        # 2. Before 3D render
        bef_p = os.path.join(BEFORE_DIR, f"{vid}-render-three-quarter.png")
        bef_im = Image.open(bef_p).convert("RGB")
        canvas.paste(fit(bef_im, col_w, ROW_H - 36), (col_x[1], y + 18))

        # 3. After 3D render
        aft_p = os.path.join(ROOT, vinfo["renders"]["three-quarter"])
        aft_im = Image.open(aft_p).convert("RGB")
        canvas.paste(fit(aft_im, col_w, ROW_H - 36), (col_x[2], y + 18))

        # Subtle border around After column to highlight final result
        d.rectangle([col_x[2], y + 18, col_x[2] + col_w, y + ROW_H - 18], outline=(218, 178, 86), width=2)
        y += ROW_H

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    canvas.save(OUT_PATH, "PNG")
    print("Saved:", OUT_PATH, os.path.getsize(OUT_PATH))


if __name__ == "__main__":
    main()
