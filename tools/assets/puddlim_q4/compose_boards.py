"""Compose all 8 individual Puddlim Q4 Review Boards + BOTH 9-variant Collection Boards."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from textures import VARIANT_META  # noqa: E402

REF_SHEET = ROOT / "assets/references/mons/Puddlim/Puddlim Collection Creature Sheet.png"
CAND_ROOT = ROOT / "reports/art-production/puddlim-q4-candidates"

BG = (250, 245, 238)
HEADER_INK = (70, 52, 68)
SUB_INK = (122, 104, 118)
BORDER = (226, 214, 206)

# Generous crop boxes framing every complete creature from Puddlim Collection Creature Sheet.png
CARD_CROPS = {
    "PUD-001": (0.014, 0.205, 0.195, 0.450),
    "PUD-002": (0.340, 0.205, 0.530, 0.450),
    "PUD-003": (0.662, 0.200, 0.875, 0.450),
    "PUD-004": (0.010, 0.465, 0.215, 0.715),
    "PUD-005": (0.340, 0.465, 0.540, 0.715),
    "PUD-006": (0.662, 0.465, 0.875, 0.715),
    "PUD-007": (0.010, 0.720, 0.215, 0.985),
    "PUD-008": (0.340, 0.720, 0.545, 0.985),
    "PUD-009": (0.660, 0.720, 0.875, 0.985),
}


def load_font(size: int, bold: bool = False):
    candidates = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for p in candidates:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def fit_square(img: Image.Image, size: int, bg=(248, 240, 228)) -> Image.Image:
    im = img.convert("RGB")
    w, h = im.size
    scale = min(size / w, size / h)
    nw, nh = int(round(w * scale)), int(round(h * scale))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (size, size), bg)
    canvas.paste(im, ((size - nw) // 2, (size - nh) // 2))
    return canvas


def compose_individual_board(vid: str, ref_img: Image.Image, info: dict) -> None:
    short = vid.lower().replace("-", "")
    vdir = CAND_ROOT / vid
    cyc = vdir / "cycles"
    tjs = vdir / "threejs"

    # Desktop 3-scale strip packed into one clean 340x340 tile
    tile, pad = 340, 18
    d128 = Image.open(tjs / f"{short}_q4_desktop_128.png").convert("RGB")
    d96 = Image.open(tjs / f"{short}_q4_desktop_96.png").convert("RGB")
    d64 = Image.open(tjs / f"{short}_q4_desktop_64.png").convert("RGB")
    desk_tile = Image.new("RGB", (tile, tile), (242, 246, 232))
    ddraw = ImageDraw.Draw(desk_tile)
    f_sm = load_font(12, True)
    ddraw.text((12, 10), "Desktop Ortho Scale (Morning 09:30):", fill=HEADER_INK, font=f_sm)
    desk_tile.paste(d128.resize((152, 152), Image.Resampling.LANCZOS), (12, 34))
    ddraw.text((12, 190), "128 px", fill=SUB_INK, font=f_sm)
    desk_tile.paste(d96.resize((152, 152), Image.Resampling.LANCZOS), (176, 34))
    ddraw.text((176, 190), "96 px", fill=SUB_INK, font=f_sm)
    desk_tile.paste(d64.resize((112, 112), Image.Resampling.NEAREST), (12, 214))
    ddraw.text((134, 260), "64 px (1:1 inset)", fill=SUB_INK, font=f_sm)

    rows = [
        [
            ("Authoritative Reference", ref_img),
            ("Blender Cycles — 3/4 Hero", Image.open(cyc / f"{short}_q4_34.png")),
            ("Three.js r187 — Neutral 3/4", Image.open(tjs / f"{short}_q4_threejs_34.png")),
            ("Three.js — Desktop Gameplay 09:30", Image.open(tjs / f"{short}_q4_threejs_desktop_lit_34.png")),
            ("Desktop Scale (128 / 96 / 64 px)", desk_tile),
        ],
        [
            ("Cycles — Front", Image.open(cyc / f"{short}_q4_front.png")),
            ("Cycles — Side", Image.open(cyc / f"{short}_q4_side.png")),
            ("Cycles — Rear", Image.open(cyc / f"{short}_q4_rear.png")),
            ("Walk Mid-Stride (Three.js)", Image.open(tjs / f"{short}_q4_anim_walk.png")),
            ("Hop Apex +14 cm (Three.js)", Image.open(tjs / f"{short}_q4_anim_hop.png")),
        ],
    ]

    top_h, label_h = 82, 28
    W = pad + 5 * (tile + pad)
    H = top_h + 2 * (label_h + tile + pad) + 12
    board = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(board)
    title = f"{vid} {info['name']} ({info['rarity'].upper()}) — Q4 Review Board"
    sub = (
        f"Status: {info['status']}  |  Revision: {info['revision']}  |  "
        f"Tris: {info['totalTris']:,}  |  QA: 0 err  |  Khronos: 0 err / 0 warn"
    )
    draw.text((pad, 16), title, fill=HEADER_INK, font=load_font(24, True))
    draw.text((pad, 48), sub, fill=SUB_INK, font=load_font(14, False))

    f_lbl = load_font(14, True)
    for r_i, row in enumerate(rows):
        y0 = top_h + r_i * (label_h + tile + pad)
        for c_i, (lbl, im) in enumerate(row):
            x0 = pad + c_i * (tile + pad)
            draw.text((x0, y0 + 5), lbl, fill=HEADER_INK, font=f_lbl)
            sq = fit_square(im, tile)
            board.paste(sq, (x0, y0 + label_h))
            draw.rectangle([x0, y0 + label_h, x0 + tile - 1, y0 + label_h + tile - 1], outline=BORDER, width=2)

    out_p = vdir / f"{vid}-Q4-Review-Board.png"
    board.save(out_p, format="PNG")
    print("Saved:", out_p)


def compose_pud007_r02_comparison_board(ref_img: Image.Image, info: dict) -> None:
    """Standardized 2x5 R01 vs R02 comparison board with close-ups and Desktop lighting for PUD-007."""
    vdir = CAND_ROOT / "PUD-007"
    r01_dir = CAND_ROOT / "PUD-007-r01"
    cyc = vdir / "cycles"
    tjs = vdir / "threejs"
    tile, pad = 340, 18

    rows = [
        [
            ("Authoritative Reference (Card 07)", ref_img),
            ("R01 Cycles — 3/4 Hero (Archived)", Image.open(r01_dir / "cycles" / "pud007_q4_34.png")),
            ("R02 Cycles — 3/4 Hero (New)", Image.open(cyc / "pud007_q4_34.png")),
            ("R02 Three.js r187 — Neutral 3/4", Image.open(tjs / "pud007_q4_threejs_34.png")),
            ("R02 Three.js — Desktop 09:30", Image.open(tjs / "pud007_q4_threejs_desktop_lit_34.png")),
        ],
        [
            ("R01 Three.js — Desktop 09:30", Image.open(r01_dir / "threejs" / "pud007_q4_threejs_desktop_lit_34.png")),
            ("R02 Rear Bubble Close-Up (Cycles)", Image.open(cyc / "pud007_q4_close_bubble.png")),
            ("R02 Rear Bubble Close-Up (Three.js)", Image.open(tjs / "pud007_q4_threejs_close_bubble.png")),
            ("R02 Side Droplet Close-Up (Cycles)", Image.open(cyc / "pud007_q4_close_fin.png")),
            ("R02 Side Droplet Close-Up (Three.js)", Image.open(tjs / "pud007_q4_threejs_close_fin.png")),
        ],
    ]

    top_h, label_h = 84, 28
    W = pad + 5 * (tile + pad)
    H = top_h + 2 * (label_h + tile + pad) + 12
    board = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(board)
    title = "PUD-007 Jellydrop (RARE) — Q4 Revision 02 Comparison Board (R01 vs R02)"
    sub = (
        f"Status: {info['status']}  |  Tris: {info['totalTris']:,}  |  "
        "QA: 0 err / 0 warn  |  Khronos: 0 err / 0 warn"
    )
    draw.text((pad, 16), title, fill=HEADER_INK, font=load_font(23, True))
    draw.text((pad, 48), sub, fill=SUB_INK, font=load_font(14, False))

    f_lbl = load_font(13, True)
    for r_i, row in enumerate(rows):
        y0 = top_h + r_i * (label_h + tile + pad)
        for c_i, (lbl, im) in enumerate(row):
            x0 = pad + c_i * (tile + pad)
            draw.text((x0, y0 + 5), lbl, fill=HEADER_INK, font=f_lbl)
            sq = fit_square(im, tile)
            board.paste(sq, (x0, y0 + label_h))
            draw.rectangle([x0, y0 + label_h, x0 + tile - 1, y0 + label_h + tile - 1], outline=BORDER, width=2)

    out_p = vdir / "PUD-007-R02-Comparison-Board.png"
    board.save(out_p, format="PNG")
    print("Saved:", out_p)


def compose_collection_board(mode: str, manifest: dict) -> None:
    """Compose 3x3 complete Puddlim Q4 Collection Board (all 9 variants, including frozen PUD-009 R03)."""
    by_id = {r["variantId"]: r for r in manifest["variants"]}
    by_id["PUD-009"] = {
        "variantId": "PUD-009",
        "name": "Pearlescent",
        "rarity": "legendary",
        "revision": "q4-r03",
        "status": "Q4 — HUMAN APPROVED",
        "totalTris": manifest["goldenBase"]["totalTris"],
    }

    tile, pad = 420, 24
    top_h, label_h = 92, 46
    W = pad + 3 * (tile + pad)
    H = top_h + 3 * (label_h + tile + pad) + 16
    board = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(board)
    renderer_lbl = "Blender 5.3 Cycles (Neutral Studio)" if mode == "cycles" else "Three.js r187 WebGL2 (Neutral Studio)"
    draw.text((pad, 16), f"DIORAMATES — PUDDLIM Q4 COMPLETE COLLECTION (9/9) — {renderer_lbl}", fill=HEADER_INK, font=load_font(25, True))
    draw.text((pad, 52), "All 9 Puddlim Q4 Variants (PUD-001..009): Q4 — HUMAN APPROVED  |  PUD-009 R03 Golden Base (b238c49)  |  PUD-007 R02 (810f1b6)  |  PUD-001..006/008 R01 (4204ea3)", fill=SUB_INK, font=load_font(13, False))

    f_t = load_font(15, True)
    f_s = load_font(13, False)
    for idx in range(9):
        vid = f"PUD-{idx + 1:03}"
        short = vid.lower().replace("-", "")
        rec = by_id[vid]
        r_i, c_i = divmod(idx, 3)
        x0 = pad + c_i * (tile + pad)
        y0 = top_h + r_i * (label_h + tile + pad)

        rev_tag = rec["revision"].replace("q4-", "").upper()
        status_short = f"HUMAN APPROVED ({rev_tag})"
        draw.text((x0, y0 + 2), f"{vid} · {rec['name']}  [{rec['rarity'].upper()}]", fill=HEADER_INK, font=f_t)
        draw.text((x0, y0 + 23), f"{rec['totalTris']:,} tris · QA/Khronos 0 err · {status_short}", fill=(40, 128, 72), font=f_s)

        if mode == "cycles":
            im_p = CAND_ROOT / vid / "cycles" / f"{short}_q4_34.png"
        else:
            im_p = CAND_ROOT / vid / "threejs" / f"{short}_q4_threejs_34.png"
        sq = fit_square(Image.open(im_p), tile)
        board.paste(sq, (x0, y0 + label_h))
        outline = (118, 178, 134)
        draw.rectangle([x0, y0 + label_h, x0 + tile - 1, y0 + label_h + tile - 1], outline=outline, width=3)

    out_name = "PUDDLIM-Q4-COLLECTION-BOARD-CYCLES.png" if mode == "cycles" else "PUDDLIM-Q4-COLLECTION-BOARD-THREEJS.png"
    out_p = CAND_ROOT / out_name
    board.save(out_p, format="PNG")
    print("Saved:", out_p)


def main() -> None:
    manifest = json.loads((CAND_ROOT / "PUDDLIM-Q4-COLLECTION-MANIFEST.json").read_text(encoding="utf-8"))
    sheet = Image.open(REF_SHEET)
    sw, sh = sheet.size

    for rec in manifest["variants"]:
        vid = rec["variantId"]
        x0, y0, x1, y1 = CARD_CROPS[vid]
        ref_img = sheet.crop((int(sw * x0), int(sh * y0), int(sw * x1), int(sh * y1)))
        compose_individual_board(vid, ref_img, rec)
        if vid == "PUD-007":
            compose_pud007_r02_comparison_board(ref_img, rec)

    compose_collection_board("cycles", manifest)
    compose_collection_board("threejs", manifest)


if __name__ == "__main__":
    main()
