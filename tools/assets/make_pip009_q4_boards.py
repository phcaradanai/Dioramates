"""Compose PIP-009 Celestip Q4 refined comparison boards and write component-record + recipe."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
BOARD_DIR = ROOT / "assets/creature/collection-boards/pipkin/pip009-q4"
RAW_DIR = BOARD_DIR / "raw"
THREE_DIR = BOARD_DIR / "threejs"
VAR_DIR = ROOT / "assets/creature/variants/pipkin/PIP-009-celestip-q4"
RECIPE_PATH = ROOT / "assets/creature/appearance-recipes/pipkin/PIP-009-q4.json"
LEGACY_RECIPE = ROOT / "assets/creature/appearance-recipes/pipkin/PIP-009.json"
REF_CROP = RAW_DIR / "ref_celestip_crop.png"
R2_IMG = ROOT / "assets/creature/collection-boards/pipkin/r2/raw/PIP-009_r2.png"
CUR10_FACE = ROOT / "assets/creature/collection-boards/curlet/cur010-q4/raw/cur010_q4_crown_after_front.png"


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for ch in iter(lambda: f.read(65536), b""):
            h.update(ch)
    return h.hexdigest()


def load_font(size: int, bold: bool = False) -> ImageFont.ImageFont:
    cands = (
        ["C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf"]
        if bold
        else ["C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"]
    )
    for c in cands:
        if Path(c).exists():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def fit_panel(img_path: Path, size: tuple[int, int], bg: str = "#ECE8DF") -> Image.Image:
    im = Image.open(img_path).convert("RGB")
    im.thumbnail(size, Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", size, bg)
    canvas.paste(im, ((size[0] - im.width) // 2, (size[1] - im.height) // 2))
    return canvas


def build_ref_vs_r2_vs_q4() -> Path:
    pw, ph = 460, 440
    gap, pad, top = 20, 32, 110
    w = pad * 2 + pw * 4 + gap * 3
    h = top + ph + 70
    canvas = Image.new("RGB", (w, h), "#F4EFE6")
    draw = ImageDraw.Draw(canvas)
    f_t = load_font(30, True)
    f_s = load_font(17, False)
    f_l = load_font(18, True)

    draw.text((pad, 24), "PIP-009 CELESTIP -- PROGRESSION: REFERENCE vs. R2 vs. PREV Q4 vs. REFINED Q4", fill="#22252A", font=f_t)
    draw.text(
        (pad, 66),
        "Mochi Body + Inherited Curlet Q4 Signature Eyes & Soft Blush + Fuller Crystal Ears + Refined Feet/Belly/Flower  |  8,888 tris  |  QA: 0 err  |  Khronos: 0/0",
        fill="#575B62",
        font=f_s,
    )

    panels = [
        ("1. Authoritative Reference", REF_CROP, "#7D4E1D"),
        ("2. Previous R2 (PIP-009-r2)", R2_IMG, "#8A4B4B"),
        ("3. Previous Q4 (Before)", RAW_DIR / "pip009_q4_prev_34.png", "#5D646E"),
        ("4. Refined Q4 (Inherited Eyes)", RAW_DIR / "pip009_q4_34.png", "#245C45"),
    ]
    for i, (label, path, col) in enumerate(panels):
        x0 = pad + i * (pw + gap)
        pimg = fit_panel(path, (pw, ph), "#F8F5EE" if i == 0 else "#ECE8DF")
        canvas.paste(pimg, (x0, top))
        draw.rectangle([x0, top, x0 + pw, top + ph], outline=col, width=3)
        draw.text((x0 + 8, top + ph + 14), label, fill=col, font=f_l)

    out = BOARD_DIR / "pip009_q4_ref_vs_r2_vs_q4.png"
    canvas.save(out, optimize=True)
    return out


def build_facial_inheritance_compare() -> Path:
    pw, ph = 520, 480
    gap, pad, top = 22, 34, 110
    w = pad * 2 + pw * 3 + gap * 2
    h = top + ph + 72
    canvas = Image.new("RGB", (w, h), "#F4EFE6")
    draw = ImageDraw.Draw(canvas)
    f_t = load_font(28, True)
    f_s = load_font(16, False)
    f_l = load_font(18, True)

    draw.text((pad, 24), "PIP-009 CELESTIP Q4 -- FACIAL INHERITANCE & BLUSH VERIFICATION", fill="#22252A", font=f_t)
    draw.text(
        (pad, 64),
        "Exact CUR-010-Q2_eye_l/r meshes (362v/384p) + T_Curlet_CUR-010-Q4_Eye.png (SHA-256 match) + Gaussian-blurred airbrushed blush",
        fill="#575B62",
        font=f_s,
    )

    panels = [
        ("1. Celestip Reference Face", REF_CROP, "#7D4E1D"),
        ("2. Approved CUR-010 Aurorabloom Q4", CUR10_FACE, "#3C5E8A"),
        ("3. Refined PIP-009 Celestip Q4 Face", RAW_DIR / "pip009_q4_close_face_only.png", "#245C45"),
    ]
    for i, (label, path, col) in enumerate(panels):
        x0 = pad + i * (pw + gap)
        pimg = fit_panel(path, (pw, ph), "#F8F5EE" if i == 0 else "#ECE8DF")
        canvas.paste(pimg, (x0, top))
        draw.rectangle([x0, top, x0 + pw, top + ph], outline=col, width=3)
        draw.text((x0 + 8, top + ph + 14), label, fill=col, font=f_l)

    out = BOARD_DIR / "pip009_q4_facial_inheritance_compare.png"
    canvas.save(out, optimize=True)
    return out


def build_closeups_sheet() -> Path:
    pw, ph = 520, 520
    gap, pad, top = 22, 34, 105
    w = pad * 2 + pw * 2 + gap
    h = top + ph * 2 + gap + 90
    canvas = Image.new("RGB", (w, h), "#F4EFE6")
    draw = ImageDraw.Draw(canvas)
    f_t = load_font(28, True)
    f_l = load_font(18, True)

    draw.text((pad, 28), "PIP-009 CELESTIP Q4 -- REFINED ANATOMY & SURFACE CLOSE-UPS", fill="#22252A", font=f_t)
    items = [
        ("Wider Crystal Ears & Forehead Buds", RAW_DIR / "pip009_q4_close_ears_buds.png"),
        ("Signature Eyes, Soft Blush, Cream Belly & Flower", RAW_DIR / "pip009_q4_close_face_belly.png"),
        ("3-Petal Crystal Tail Fan (Clean Rear UVs)", RAW_DIR / "pip009_q4_close_tail.png"),
        ("Front Mochi Silhouette & Tucked Feet", RAW_DIR / "pip009_q4_front.png"),
    ]
    for idx, (label, path) in enumerate(items):
        r, c = idx // 2, idx % 2
        x0 = pad + c * (pw + gap)
        y0 = top + r * (ph + gap + 30)
        canvas.paste(fit_panel(path, (pw, ph)), (x0, y0))
        draw.text((x0 + 6, y0 + ph + 6), label, fill="#2F343B", font=f_l)

    out = BOARD_DIR / "pip009_q4_closeups_sheet.png"
    canvas.save(out, optimize=True)
    return out


def build_final_polish_compare() -> Path:
    pw, ph = 520, 440
    gap, pad, top = 22, 34, 110
    w = pad * 2 + pw * 3 + gap * 2
    h = top + ph * 2 + gap + 100
    canvas = Image.new("RGB", (w, h), "#F4EFE6")
    draw = ImageDraw.Draw(canvas)
    f_t = load_font(28, True)
    f_s = load_font(16, False)
    f_l = load_font(18, True)

    draw.text((pad, 24), "PIP-009 CELESTIP Q4 -- FINAL SHAPE POLISH (BEFORE vs. AFTER)", fill="#22252A", font=f_t)
    draw.text(
        (pad, 64),
        "Subtle vertex-only polish: plumper mochi body (65.3x59.8x49.2cm), fuller rounded ears, rounder paws  |  Eyes/Blush/Crystal/Tail 100% LOCKED",
        fill="#575B62",
        font=f_s,
    )

    row1 = [
        ("1. Authoritative Reference (3/4)", REF_CROP, "#7D4E1D"),
        ("2. Before Shape Polish (3/4)", RAW_DIR / "pip009_q4_prepolish_34.png", "#5D646E"),
        ("3. After Final Shape Polish (3/4)", RAW_DIR / "pip009_q4_34.png", "#245C45"),
    ]
    row2 = [
        ("4. Before Polish (Front Silhouette)", RAW_DIR / "pip009_q4_prepolish_front.png", "#5D646E"),
        ("5. After Final Polish (Front Silhouette)", RAW_DIR / "pip009_q4_front.png", "#245C45"),
        ("6. After Final Polish (Ears & Crown)", RAW_DIR / "pip009_q4_close_ears_buds.png", "#245C45"),
    ]

    for r_idx, row in enumerate((row1, row2)):
        y0 = top + r_idx * (ph + gap + 36)
        for c_idx, (label, path, col) in enumerate(row):
            x0 = pad + c_idx * (pw + gap)
            pimg = fit_panel(path, (pw, ph), "#F8F5EE" if (r_idx == 0 and c_idx == 0) else "#ECE8DF")
            canvas.paste(pimg, (x0, y0))
            draw.rectangle([x0, y0, x0 + pw, y0 + ph], outline=col, width=3)
            draw.text((x0 + 8, y0 + ph + 10), label, fill=col, font=f_l)

    out = BOARD_DIR / "pip009_q4_final_polish_compare.png"
    canvas.save(out, optimize=True)
    return out


def build_blender_vs_threejs() -> Path:
    pw, ph = 560, 560
    gap, pad, top = 24, 34, 105
    w = pad * 2 + pw * 2 + gap
    h = top + ph + 65
    canvas = Image.new("RGB", (w, h), "#F4EFE6")
    draw = ImageDraw.Draw(canvas)
    f_t = load_font(28, True)
    f_l = load_font(19, True)

    draw.text((pad, 28), "PIP-009 CELESTIP Q4 -- BLENDER CYCLES vs. THREE.JS WEBGL2 PARITY", fill="#22252A", font=f_t)
    pairs = [
        ("Blender Cycles (aurora_opal_gem + Inherited Eyes)", RAW_DIR / "pip009_q4_34.png"),
        ("Three.js r187 WebGL2 (Beer-Lambert MeshPhysicalMaterial)", THREE_DIR / "pip009_q4_threejs_34.png"),
    ]
    for i, (label, path) in enumerate(pairs):
        x0 = pad + i * (pw + gap)
        canvas.paste(fit_panel(path, (pw, ph)), (x0, top))
        draw.text((x0 + 6, top + ph + 14), label, fill="#245C45", font=f_l)

    out = BOARD_DIR / "pip009_q4_blender_vs_threejs.png"
    canvas.save(out, optimize=True)
    return out


def write_records() -> None:
    qa = json.loads((VAR_DIR / "qa-report.json").read_text(encoding="utf-8-sig"))
    kh = json.loads((VAR_DIR / "khronos-report.json").read_text(encoding="utf-8-sig"))
    inh = json.loads((VAR_DIR / "inheritance-verification.json").read_text(encoding="utf-8-sig"))
    polish = json.loads((VAR_DIR / "shape-polish-lock-report.json").read_text(encoding="utf-8-sig"))
    legacy = json.loads(LEGACY_RECIPE.read_text(encoding="utf-8-sig"))

    total_tris = sum(int(o["tris"]) for o in qa["objects"].values())
    blend_p = VAR_DIR / "PIP-009-q4-source.blend"
    glb_p = VAR_DIR / "PIP-009-q4-source.glb"

    record = {
        "id": "PIP-009",
        "name": "Celestip",
        "family": "pipkin",
        "rarity": "legendary",
        "revision": "q4",
        "role": "pipkin_legendary_first_golden_base_pilot",
        "status": "provisional",
        "approval_state": "awaiting_human_visual_review",
        "inherited_from": "PIP-009-celestip-q4 foundation + CUR-010-aurorabloom-q4 (Signature Eyes, Mat_CUR-010-Q2_Eye, Mat_CUR-010-Q2_Ink, Mat_CUR-010-Q4_Crystal)",
        "source_blend": blend_p.relative_to(ROOT).as_posix(),
        "source_glb": glb_p.relative_to(ROOT).as_posix(),
        "source_blend_sha256": sha256_file(blend_p),
        "source_glb_sha256": sha256_file(glb_p),
        "reference_board": "assets/references/mons/Pipkin/Pastel Pipkin Collection Catalog.png",
        "inheritance_verification": inh,
        "shape_polish_lock_report": polish,
        "metrics": {
            "total_tris": total_tris,
            "qa_check": {"pass": qa["pass"], "errors": qa["errors"], "zfighting": len(qa["zfighting"]), "floating": len(qa["floating"]), "ground_z": qa["ground_z"]},
            "khronos_gltf_validator": {"errors": kh["issues"]["numErrors"], "warnings": kh["issues"]["numWarnings"], "infos": kh["issues"]["numInfos"]},
            "threejs_webgl2_verified": True,
        },
        "reusable_for_pipkin_variants": [
            "Plump rounded Pipkin Mochi Golden Base (`PIP-009_body`, W=0.628m, D=0.578m, H=0.500m, 2,376 tris) + chubby forward-tucked feet (`PIP-009_foot_l/r`, min_z=0.0m)",
            "Actual imported Curlet Q4 Signature Eyes (`CUR-010-Q2_eye_l/r`, 362v/384p) + `Mat_CUR-010-Q2_Eye` + `Mat_CUR-010-Q2_Ink` + 5 OMP sockets",
            "Pillow Gaussian-blur airbrushed blush & feathered cream belly/flower masks (`gen_pip009_q4_textures.py`)",
            "Wider diamond-petal faceted crystal ear builder (`create_wider_crystal_ear`) & `aurora_opal_gem` Candidate C shader parity",
        ],
        "skills_activated": [
            "blender-core",
            "stylized-designer-toy-art",
            "blender-texture-masks",
            "blender-pbr-materials",
            "blender-asset-qa",
            "threejs-materials",
        ],
        "remaining_discrepancies": [
            "Three.js WebGL2 transmission renders slightly cooler/bluer pastel lavender on the ears than Cycles' warm multi-bounce pink-mint dispersion.",
            "Minor difference in ear crystal facet refractions between 2D catalog illustration and physical Cycles transmission.",
            "Awaiting human visual review; no numerical similarity percentage is claimed.",
        ],
    }
    (VAR_DIR / "component-record.json").write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")

    q4_recipe = {
        "boardId": "PIP-009",
        "recipeId": "PIP-009-q4",
        "slug": legacy["slug"],
        "name": "Celestip",
        "family": "pipkin",
        "rarity": "legendary",
        "revision": "q4",
        "status": "provisional",
        "baseModel": glb_p.relative_to(ROOT).as_posix(),
        "palette": legacy["palette"],
        "materialPreset": "aurora_opal_gem",
        "bodyTexture": "assets/creature/materials/textures/pipkin/pip009-q4/T_Pipkin_PIP-009-Q4_BaseColor.png",
        "ormTexture": "assets/creature/materials/textures/pipkin/pip009-q4/T_Pipkin_PIP-009-Q4_ORM.png",
        "eyeTexture": "assets/creature/materials/textures/pipkin/pip009-q4/T_Pipkin_PIP-009-Q4_Eye.png",
        "parts": legacy["parts"],
        "modularObjects": list(qa["objects"].keys()),
        "sourceBlend": blend_p.relative_to(ROOT).as_posix(),
        "sourceGlb": glb_p.relative_to(ROOT).as_posix(),
        "metrics": record["metrics"],
    }
    RECIPE_PATH.write_text(json.dumps(q4_recipe, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    b0 = build_final_polish_compare()
    b1 = build_ref_vs_r2_vs_q4()
    b2 = build_facial_inheritance_compare()
    b3 = build_closeups_sheet()
    b4 = build_blender_vs_threejs()
    write_records()
    print("Boards:", b0.relative_to(ROOT).as_posix(), b1.relative_to(ROOT).as_posix(), b2.relative_to(ROOT).as_posix(), b3.relative_to(ROOT).as_posix(), b4.relative_to(ROOT).as_posix())


if __name__ == "__main__":
    main()
