"""Compose Human Approval Gate standardized comparison boards for PUD-009 Pearlescent Q4 Revision 03.

Every R01, R02, and R03 comparison panel is rendered with strictly identical camera angle,
framing, viewing scale, and lighting (neutral production studio + actual desktop gameplay lighting).

Generates five inspection boards:
  1. PUD-009-R03-Reference-vs-Revisions.png  (Ref | R01 | R02 | R03 Cycles | R03 Three.js Neutral | R03 Three.js Desktop Lit)
  2. PUD-009-R03-Feet-and-Pearls.png         (Feet R01 -> R02 -> R03 Cycles/Three.js + Pearl Material Close-ups Cycles/Three.js)
  3. PUD-009-R03-Tail-and-Fin.png            (Tail Front/Side/Rear + Side Fin Position R01 -> R02 -> R03)
  4. PUD-009-R03-Multi-Angle.png             (Front/Side/Rear Cycles & Three.js + Tail Three.js Front/Side/Rear)
  5. PUD-009-R03-Animation-and-Desktop.png   (Walk/Hop/Land Squash + Actual Desktop Lighting 128/96/64 px)
"""

from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
REF_SHEET = ROOT / "assets/references/mons/Puddlim/Puddlim Collection Creature Sheet.png"
OUT_ROOT = ROOT / "reports/art-production/puddlim-q4-candidates/PUD-009"
CYC = OUT_ROOT / "cycles"
TJS = OUT_ROOT / "threejs"
STD_R1 = ROOT / "tmp/pud009_std_compare/r01"
STD_R2 = ROOT / "tmp/pud009_std_compare/r02"

BG = (250, 245, 238)
HEADER_INK = (70, 52, 68)
SUB_INK = (122, 104, 118)
BORDER = (226, 214, 206)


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


def compose_grid_board(
    out_path: Path,
    title: str,
    subtitle: str,
    rows: list[list[tuple[str, Image.Image]]],
    tile: int = 400,
    pad: int = 20,
) -> None:
    ncols = max(len(r) for r in rows)
    nrows = len(rows)
    top_h = 84
    label_h = 30
    W = pad + ncols * (tile + pad)
    H = top_h + nrows * (label_h + tile + pad) + 14

    board = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(board)
    draw.text((pad, 16), title, fill=HEADER_INK, font=load_font(24, True))
    draw.text((pad, 48), subtitle, fill=SUB_INK, font=load_font(14, False))

    f_lbl = load_font(14, True)
    for r_i, row in enumerate(rows):
        y0 = top_h + r_i * (label_h + tile + pad)
        for c_i, (label, img) in enumerate(row):
            x0 = pad + c_i * (tile + pad)
            draw.text((x0, y0 + 5), label, fill=HEADER_INK, font=f_lbl)
            sq = fit_square(img, tile)
            board.paste(sq, (x0, y0 + label_h))
            draw.rectangle([x0, y0 + label_h, x0 + tile - 1, y0 + label_h + tile - 1], outline=BORDER, width=2)

    board.save(out_path, format="PNG")
    print("Saved:", out_path)


def main() -> None:
    sheet = Image.open(REF_SHEET)
    sw, sh = sheet.size
    ref_crop = sheet.crop((int(sw * 0.665), int(sh * 0.73), int(sw * 0.865), int(sh * 0.975)))

    # 1. Standardized Reference vs R01 vs R02 vs R03 (Cycles + Three.js Neutral + Three.js Desktop Lighting)
    compose_grid_board(
        OUT_ROOT / "PUD-009-R03-Reference-vs-Revisions.png",
        "PUD-009 Pearlescent — Q4 Revision 03 Standardized Comparison",
        "Status: Q4 Revision 03 — Pending Human Visual Approval  |  13,580 tris  |  QA: 0 err / 0 warn  |  Khronos: 0 err / 0 warn  |  Identical Camera & Lighting across R01/R02/R03",
        [
            [
                ("Authoritative Reference (Sheet 09)", ref_crop),
                ("R01 Baseline (Standardized Cycles)", Image.open(STD_R1 / "cycles/r01_34.png")),
                ("R02 Rejected (Standardized Cycles)", Image.open(STD_R2 / "cycles/r02_34.png")),
            ],
            [
                ("R03 Revised (Blender Cycles — Neutral Studio)", Image.open(CYC / "pud009_q4_34.png")),
                ("R03 Revised (Three.js r187 — Neutral Studio)", Image.open(TJS / "pud009_q4_threejs_34.png")),
                ("R03 Revised (Three.js r187 — Desktop Gameplay Lighting)", Image.open(TJS / "pud009_q4_threejs_desktop_lit_34.png")),
            ],
        ],
        tile=440,
    )

    # 2. Foot Geometry Close-up Progression (R01 -> R02 -> R03) & Pearl Material Close-ups
    compose_grid_board(
        OUT_ROOT / "PUD-009-R03-Feet-and-Pearls.png",
        "PUD-009 Pearlescent R03 — Foot Geometry Restoration & Natural Pearl Luster",
        "Row 1: Standardized foot close-up showing R01 ovoid -> R02 cylinder regression -> R03 organic rounded feet  |  Row 2: Pearl luster & facial charm",
        [
            [
                ("Feet: R01 Rounded Baseline (Std Cycles)", Image.open(STD_R1 / "cycles/r01_close_feet.png")),
                ("Feet: R02 Cylinder Regression (Std Cycles)", Image.open(STD_R2 / "cycles/r02_close_feet.png")),
                ("Feet: R03 Organic Rounded (Cycles)", Image.open(CYC / "pud009_q4_close_feet.png")),
                ("Feet: R03 Organic Rounded (Three.js)", Image.open(TJS / "pud009_q4_threejs_close_feet.png")),
            ],
            [
                ("Pearls: R03 Natural Luster (Cycles)", Image.open(CYC / "pud009_q4_close_pearls.png")),
                ("Pearls: R03 Natural Luster (Three.js)", Image.open(TJS / "pud009_q4_threejs_close_pearls.png")),
                ("Face & Cheeks: R03 Preserved (Cycles)", Image.open(CYC / "pud009_q4_close_face.png")),
                ("Side Fin Close-up: R03 Mini-Shell (Three.js)", Image.open(TJS / "pud009_q4_threejs_close_fin.png")),
            ],
        ],
        tile=380,
    )

    # 3. Tail Front/Side/Rear Reconstruction & Side Fin Position Progression (R01 -> R02 -> R03)
    compose_grid_board(
        OUT_ROOT / "PUD-009-R03-Tail-and-Fin.png",
        "PUD-009 Pearlescent R03 — Sculpted 3D Seashell Tail & Forward Side Fin Placement",
        "Row 1: Reconstructed 4-lobed 3D seashell tail (Front / Side / Rear, Cycles)  |  Row 2: Side fin landmark alignment (R01 -> R02 -> R03, standardized camera)",
        [
            [
                ("Tail — Front 3/4 View (Cycles)", Image.open(CYC / "pud009_q4_tail_front.png")),
                ("Tail — Side View (Cycles)", Image.open(CYC / "pud009_q4_tail_side.png")),
                ("Tail — Rear View (Cycles)", Image.open(CYC / "pud009_q4_tail_rear.png")),
            ],
            [
                ("Side Fin: R01 Rearward (Std Cycles)", Image.open(STD_R1 / "cycles/r01_close_fin.png")),
                ("Side Fin: R02 Still Rearward (Std Cycles)", Image.open(STD_R2 / "cycles/r02_close_fin.png")),
                ("Side Fin: R03 Forward Mini-Shell (Cycles)", Image.open(CYC / "pud009_q4_close_fin.png")),
            ],
        ],
        tile=420,
    )

    # 4. Multi-Angle Turnaround + Three.js Tail Views
    compose_grid_board(
        OUT_ROOT / "PUD-009-R03-Multi-Angle.png",
        "PUD-009 Pearlescent R03 — Full Multi-Angle & Runtime Tail Verification",
        "Front, Side, and Rear views in Cycles (Row 1) & Three.js r187 (Row 2), plus Three.js Tail Front/Side/Rear (Row 3)",
        [
            [
                ("Cycles — Front", Image.open(CYC / "pud009_q4_front.png")),
                ("Cycles — Side", Image.open(CYC / "pud009_q4_side.png")),
                ("Cycles — Rear", Image.open(CYC / "pud009_q4_rear.png")),
            ],
            [
                ("Three.js WebGL2 — Front", Image.open(TJS / "pud009_q4_threejs_front.png")),
                ("Three.js WebGL2 — Side", Image.open(TJS / "pud009_q4_threejs_side.png")),
                ("Three.js WebGL2 — Rear", Image.open(TJS / "pud009_q4_threejs_rear.png")),
            ],
            [
                ("Three.js — Tail Front 3/4", Image.open(TJS / "pud009_q4_threejs_tail_front.png")),
                ("Three.js — Tail Side", Image.open(TJS / "pud009_q4_threejs_tail_side.png")),
                ("Three.js — Tail Rear", Image.open(TJS / "pud009_q4_threejs_tail_rear.png")),
            ],
        ],
        tile=380,
    )

    # 5. Walking, Hopping, Landing Animation Validation + Actual Desktop Gameplay-Scale Previews
    w_im = Image.open(TJS / "pud009_q4_anim_walk.png")
    h_im = Image.open(TJS / "pud009_q4_anim_hop.png")
    l_im = Image.open(TJS / "pud009_q4_anim_land.png")
    d128 = Image.open(TJS / "pud009_q4_desktop_128.png")
    d96 = Image.open(TJS / "pud009_q4_desktop_96.png")
    d64 = Image.open(TJS / "pud009_q4_desktop_64.png")

    pad = 22
    tile = 390
    W = pad + 3 * (tile + pad)
    H = 84 + 30 + tile + 28 + 26 + 206 + 24
    board = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(board)
    draw.text((pad, 16), "PUD-009 Pearlescent R03 — Locomotion & Desktop Gameplay-Scale Preview", fill=HEADER_INK, font=load_font(24, True))
    draw.text((pad, 48), "Three.js r187 WebGL2: Walk Mid-Stride, Hop Apex (+14 cm), Landing Squash (+0.18) & Actual Desktop Gameplay Lighting (128 / 96 / 64 px)", fill=SUB_INK, font=load_font(14, False))

    f_lbl = load_font(15, True)
    for i, (lbl, im) in enumerate([
        ("Walk Mid-Stride (footL=0.92, reach=+2.2 cm)", w_im),
        ("Hop Apex (lift=+14 cm, squash=-0.10)", h_im),
        ("Landing Squash (squash=+0.18, volume=0.5)", l_im),
    ]):
        x = pad + i * (tile + pad)
        y = 84
        draw.text((x, y + 4), lbl, fill=HEADER_INK, font=f_lbl)
        board.paste(fit_square(im, tile), (x, y + 30))
        draw.rectangle([x, y + 30, x + tile - 1, y + 30 + tile - 1], outline=BORDER, width=2)

    y_desk = 84 + 30 + tile + 24
    draw.text((pad, y_desk), "Desktop Gameplay-Scale Orthographic (33° pitch / 45° yaw, PocketWorld 09:30 Morning Lighting, 1:1 px):", fill=HEADER_INK, font=f_lbl)
    for i, (lbl, im) in enumerate([("128 px", d128), ("96 px", d96), ("64 px", d64)]):
        x = pad + i * 220
        y = y_desk + 28
        draw.text((x, y), lbl, fill=HEADER_INK, font=load_font(14, True))
        board.paste(im.convert("RGB"), (x, y + 22))
        draw.rectangle([x, y + 22, x + 179, y + 22 + 179], outline=BORDER, width=2)

    board.save(OUT_ROOT / "PUD-009-R03-Animation-and-Desktop.png", format="PNG")
    print("Saved:", OUT_ROOT / "PUD-009-R03-Animation-and-Desktop.png")


if __name__ == "__main__":
    main()
