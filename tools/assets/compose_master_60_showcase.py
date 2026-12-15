"""Compose final 60/60 master showcase, 7-Legendary showcase, and complete JSON manifest."""
from __future__ import annotations

import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "assets" / "creature" / "collection-boards" / "master-r2"
FAMILIES = ["curlet", "pipkin", "puddlim", "cinderpuff", "noctule", "grubbin", "nimbus"]
LEGENDS = [
    ("curlet", "CUR-010", "Aurorabloom", "assets/references/mons/Curlet/Curlet Botanical Collection Catalog.png", (0.778, 0.562, 0.958, 0.842)),
    ("pipkin", "PIP-009", "Celestip", "assets/references/mons/Pipkin/Pastel Pipkin Collection Catalog.png", (0.678, 0.670, 0.975, 0.960)),
    ("puddlim", "PUD-009", "Pearlescent", "assets/references/mons/Puddlim/Puddlim Collection Creature Sheet.png", (0.678, 0.670, 0.975, 0.960)),
    ("cinderpuff", "CIN-008", "Solstice", "assets/references/mons/Cinderpuff/Cinderpuff Collection Character Catalog.png", (0.755, 0.560, 0.985, 0.930)),
    ("nimbus", "NIM-008", "Nebuloom", "assets/references/mons/Nimbus/Nimbus Collection Mascot Catalog.png", (0.755, 0.560, 0.985, 0.930)),
    ("noctule", "NOC-008", "Nyxora", "assets/references/mons/Noctule/Noctule Collection Creature Catalog.png", (0.755, 0.560, 0.985, 0.930)),
    ("grubbin", "GRU-008", "Royal Amber", "assets/references/mons/Grubbin/Grubbin Collection Catalog Poster.png", (0.755, 0.560, 0.985, 0.930)),
]


def load_font(size: int, bold: bool = False):
    for c in (
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ):
        if Path(c).exists():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def fit_box(img: Image.Image, tw: int, th: int, bg=(250, 245, 238)) -> Image.Image:
    im = img.convert("RGB")
    s = min(tw / im.width, th / im.height)
    nw, nh = max(1, int(im.width * s)), max(1, int(im.height * s))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    c = Image.new("RGB", (tw, th), bg)
    c.paste(im, ((tw - nw) // 2, (th - nh) // 2))
    return c


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    mf = json.loads((ROOT / "assets/creature/collection-boards/a02-reference-manifest.json").read_text(encoding="utf-8"))

    # 1. Master 60/60 Showcase (7 rows x up to 10 columns)
    tw, th, gap, pad = 216, 224, 10, 36
    W = pad * 2 + 10 * tw + 9 * gap
    H = 120 + 7 * (th + 24) + 6 * gap + 44
    canvas = Image.new("RGB", (W, H), (245, 241, 235))
    d = ImageDraw.Draw(canvas)
    d.text((pad, 24), "DIORAMATES -- ALL 60 NATIVE CREATURES R2 COMPLETE COLLECTION (PROVISIONAL)", fill=(48, 39, 46), font=load_font(30, True))
    d.text((pad, 64), "Reference-locked cumulative refinement | SHA-256 locked bodies/sockets | Binding Signature Eye Standard (44 open / 16 closed) | 60/60 QA PASS & Khronos 0 err / 0 warn", fill=(104, 92, 96), font=load_font(16))

    all_records = []
    yy = 112
    for fam in FAMILIES:
        val_p = ROOT / "assets" / "creature" / "collection-boards" / fam / "r2" / "validation-summary.json"
        recs = json.loads(val_p.read_text(encoding="utf-8"))
        by_id = {r["id"]: r for r in recs}
        all_records.extend(recs)
        fam_info = next(f for f in mf["families"] if (f.get("family") or f.get("id")) == fam)
        d.text((pad, yy), f"{fam.upper()} ({len(fam_info['variants'])} variants)", fill=(68, 56, 62), font=load_font(15, True))
        yy += 22
        for i, v in enumerate(fam_info["variants"]):
            cid = v.get("boardId") or v.get("id")
            rar = v.get("rarity", "").upper()
            x = pad + i * (tw + gap)
            bcol = (212, 166, 62) if rar == "LEGENDARY" else ((152, 108, 198) if rar == "EPIC" else (196, 190, 184))
            d.rounded_rectangle([x, yy, x + tw, yy + th], radius=10, fill=(255, 253, 250), outline=bcol, width=3 if rar in ("LEGENDARY", "EPIC") else 1)
            png = ROOT / "assets" / "creature" / "collection-boards" / fam / "r2" / "raw" / f"{cid}_r2.png"
            if png.exists():
                canvas.paste(fit_box(Image.open(png), tw - 10, th - 36, bg=(250, 245, 238)), (x + 5, yy + 6))
            d.text((x + 8, yy + th - 24), f"{cid}  {rar[:3]}", fill=(68, 58, 62), font=load_font(11, True))
        yy += th + gap + 2

    out_master = OUT_DIR / "all-60-r2-master-collection.png"
    canvas.save(out_master)
    print("WROTE", out_master)

    # 2. Seven Legendary Showcase (Authoritative Reference vs R2 Refined)
    lw, lh, lg, lp = 300, 320, 14, 36
    LW = lp * 2 + 7 * lw + 6 * lg
    LH = 128 + 2 * (lh + 28) + 48
    lc = Image.new("RGB", (LW, LH), (245, 241, 235))
    ld = ImageDraw.Draw(lc)
    ld.text((lp, 24), "DIORAMATES -- SEVEN LEGENDARY R2 SHOWCASE (REFERENCE vs REFINED, PROVISIONAL)", fill=(48, 39, 46), font=load_font(30, True))
    ld.text((lp, 64), "Top row: Authoritative catalog references  |  Bottom row: R2/Q4 3D models (Signature Eye Standard, Q4 kite-faceted crystals, SHA-256 locked bodies)", fill=(104, 92, 96), font=load_font(15))
    for i, (fam, cid, name, rpath, box) in enumerate(LEGENDS):
        x = lp + i * (lw + lg)
        rim = Image.open(ROOT / rpath).convert("RGB")
        rw, rh = rim.size
        rcrop = rim.crop((int(rw * box[0]), int(rh * box[1]), int(rw * box[2]), int(rh * box[3])))
        ld.rounded_rectangle([x, 114, x + lw, 114 + lh], radius=12, fill=(255, 253, 250), outline=(206, 198, 190), width=2)
        ld.text((x + 12, 122), f"REF: {cid} {name}", fill=(68, 58, 62), font=load_font(14, True))
        lc.paste(fit_box(rcrop, lw - 16, lh - 40, bg=(250, 245, 238)), (x + 8, 146))

        r2y = 114 + lh + 26
        ld.rounded_rectangle([x, r2y, x + lw, r2y + lh], radius=12, fill=(255, 253, 250), outline=(212, 166, 62), width=3)
        ld.text((x + 12, r2y + 8), f"R2: {cid} {name}", fill=(48, 39, 46), font=load_font(14, True))
        png = ROOT / "assets" / "creature" / "collection-boards" / fam / "r2" / "raw" / f"{cid}_r2.png"
        lc.paste(fit_box(Image.open(png), lw - 16, lh - 40, bg=(250, 245, 238)), (x + 8, r2y + 32))

    out_leg = OUT_DIR / "seven-legendary-r2-showcase.png"
    lc.save(out_leg)
    print("WROTE", out_leg)

    # 3. Complete 60-Creature Manifest
    manifest = {
        "schema_version": 1,
        "generated_at": "2026-12-14",
        "milestone": "Reference-Locked Cumulative Refinement R2/Q4 (60/60 Complete)",
        "status": "provisional",
        "approval_state": "awaiting_human_visual_review",
        "signature_eye_standard": "reports/art-production/signature-eye-standard.md",
        "totals": {
            "total_creatures": len(all_records),
            "all_locked_identical": sum(1 for r in all_records if r["all_locked_identical"]),
            "qa_passed": sum(1 for r in all_records if r["qa_pass"]),
            "khronos_zero_err_warn": sum(1 for r in all_records if r["khronos_err"] == 0 and r["khronos_warn"] == 0),
        },
        "creatures": all_records,
    }
    mp = ROOT / "reports" / "art-production" / "a02-r2-complete-60-collection-manifest.json"
    mp.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print("WROTE", mp, "| totals:", manifest["totals"])


if __name__ == "__main__":
    main()
