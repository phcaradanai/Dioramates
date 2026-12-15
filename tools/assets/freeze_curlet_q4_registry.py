"""Freeze the 10 human-visually-approved Curlet Q4 variants, build the approval
registry + Q4 appearance recipes, and compose the 2x5 approved lineup showcase.

Strictly read-only over all .blend, .glb, and texture files (zero geometry or
texture regeneration). Keeps Studio/content metadata `status` as `provisional`
per AGENTS.md Rule 2 while recording `human_visually_approved_q4`.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
VARIANTS_DIR = ROOT / "assets/creature/variants/curlet"
TEX_DIR = ROOT / "assets/creature/materials/textures/curlet"
RECIPES_DIR = ROOT / "assets/creature/appearance-recipes/curlet"
BOARDS_DIR = ROOT / "assets/creature/collection-boards/curlet"
REGISTRY_PATH = ROOT / "reports/art-production/curlet-q4-approval-registry.json"
LINEUP_PATH = BOARDS_DIR / "curlet-q4-approved-lineup.png"

CURLET_Q4_SPECS = [
    {
        "id": "CUR-001",
        "dir": "CUR-001-original-curlet-q4",
        "tex_dir": "cur001-q4",
        "render": "cur001-q4/raw/cur001_q4_34.png",
        "commit": "e5fa897",
        "foundation_locked": True,
        "badge": "FAMILY FOUNDATION",
        "material_preset": "matte_vinyl",
    },
    {
        "id": "CUR-002",
        "dir": "CUR-002-beanlet-q4",
        "tex_dir": "cur002-q4",
        "render": "cur002-q4/raw/cur002_q4_34.png",
        "commit": "c0d9c89",
        "foundation_locked": False,
        "badge": None,
        "material_preset": "matte_vinyl",
    },
    {
        "id": "CUR-003",
        "dir": "CUR-003-berrybud-q4",
        "tex_dir": "cur003-q4",
        "render": "cur003-q4/raw/cur003_q4_34.png",
        "commit": "3b4a2f7",
        "foundation_locked": False,
        "badge": None,
        "material_preset": "satin_vinyl",
    },
    {
        "id": "CUR-004",
        "dir": "CUR-004-cloverkin-q4",
        "tex_dir": "cur004-q4",
        "render": "cur004-q4/raw/cur004_q4_34.png",
        "commit": "ae5e0cd",
        "foundation_locked": False,
        "badge": None,
        "material_preset": "satin_vinyl",
    },
    {
        "id": "CUR-005",
        "dir": "CUR-005-bloomie-q4",
        "tex_dir": "cur005-q4",
        "render": "cur005-q4/raw/cur005_q4_34.png",
        "commit": "bd0e5e3",
        "foundation_locked": False,
        "badge": None,
        "material_preset": "satin_vinyl",
    },
    {
        "id": "CUR-006",
        "dir": "CUR-006-frostbud-q4",
        "tex_dir": "cur006-q4",
        "render": "cur006-q4/raw/cur006_q4_34.png",
        "commit": "51f815c",
        "foundation_locked": False,
        "badge": "CRYSTAL / ICE",
        "material_preset": "translucent_frost_crystal",
    },
    {
        "id": "CUR-007",
        "dir": "CUR-007-sporelet-q4",
        "tex_dir": "cur007-q4",
        "render": "cur007-q4/raw/cur007_q4_34.png",
        "commit": "155bc67",
        "foundation_locked": False,
        "badge": "CLOSED EYES (R2)",
        "material_preset": "velvet_vinyl",
    },
    {
        "id": "CUR-008",
        "dir": "CUR-008-amberhorn-q4",
        "tex_dir": "cur008-q4",
        "render": "cur008-q4/raw/cur008_q4_34.png",
        "commit": "3a9a6bc",
        "foundation_locked": False,
        "badge": "TRANSLUCENT AMBER",
        "material_preset": "translucent_amber",
    },
    {
        "id": "CUR-009",
        "dir": "CUR-009-moonpetal-q4",
        "tex_dir": "cur009-q4",
        "render": "cur009-q4/raw/cur009_q4_34.png",
        "commit": "1496b81",
        "foundation_locked": False,
        "badge": "PEARL SATIN",
        "material_preset": "pearl_satin",
    },
    {
        "id": "CUR-010",
        "dir": "CUR-010-aurorabloom-q4",
        "tex_dir": "q4",
        "render": "cur010-q4/raw/cur010_q4_crown_after_34.png",
        "commit": "ce2d01e",
        "foundation_locked": False,
        "badge": "GEM STD: CANDIDATE C",
        "material_preset": "aurora_opal_gem",
    },
]

RARITY_COLORS = {
    "common": ("#5B6B63", "#E6EEE9"),
    "uncommon": ("#2E6F56", "#DCEFE6"),
    "rare": ("#2C5D8F", "#DDEAF7"),
    "epic": ("#724494", "#ECE1F7"),
    "legendary": ("#995A18", "#FAEAD2"),
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write_json(path: Path, data: dict) -> None:
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def load_font(size: int, bold: bool = False) -> ImageFont.ImageFont:
    candidates = (
        ["C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf"]
        if bold
        else ["C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"]
    )
    for c in candidates:
        p = Path(c)
        if p.exists():
            return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()


def build_freeze() -> list[dict]:
    entries = []
    q4_recipe_ids = []

    for spec in CURLET_Q4_SPECS:
        vid = spec["id"]
        vdir = VARIANTS_DIR / spec["dir"]
        blend_path = vdir / f"{vid}-q4-source.blend"
        glb_path = vdir / f"{vid}-q4-source.glb"
        rec_path = vdir / "component-record.json"
        qa_path = vdir / "qa-report.json"
        kh_path = vdir / "khronos-report.json"
        lock_path = vdir / "locked-component-hashes.json"
        render_path = BOARDS_DIR / spec["render"]
        legacy_recipe_path = RECIPES_DIR / f"{vid}.json"

        for required in (blend_path, glb_path, rec_path, qa_path, kh_path, render_path, legacy_recipe_path):
            if not required.exists():
                raise FileNotFoundError(f"Missing required artifact for {vid}: {required}")

        rec = read_json(rec_path)
        qa = read_json(qa_path)
        kh = read_json(kh_path)
        legacy = read_json(legacy_recipe_path)
        locked_hashes = read_json(lock_path) if lock_path.exists() else {}

        assert qa.get("pass") is True and qa.get("errors", []) == [], f"QA failed on {vid}"
        kh_issues = kh.get("issues", {})
        assert kh_issues.get("numErrors", 1) == 0 and kh_issues.get("numWarnings", 1) == 0, f"Khronos failed on {vid}"

        tex_folder = TEX_DIR / spec["tex_dir"]
        tex_files = []
        if vid == "CUR-010":
            for tf in sorted(tex_folder.glob("T_Curlet_CUR-010-Q4_*.png")):
                tex_files.append(tf)
        else:
            for tf in sorted(tex_folder.glob("*.png")):
                tex_files.append(tf)

        tex_records = [
            {
                "path": tf.relative_to(ROOT).as_posix(),
                "sha256": sha256_file(tf),
                "bytes": tf.stat().st_size,
            }
            for tf in tex_files
        ]

        blend_sha = sha256_file(blend_path)
        glb_sha = sha256_file(glb_path)
        blend_bytes = blend_path.stat().st_size
        glb_bytes = glb_path.stat().st_size

        total_tris = sum(int(v.get("tris", 0)) for v in qa.get("objects", {}).values())
        dims = rec.get("metrics", {}).get("dims_cm", {})

        # Update component-record.json (preserving existing data; keeping status provisional per AGENTS.md Rule 2)
        rec["status"] = "provisional"
        rec["approval_state"] = "human_visually_approved_q4"
        rec["frozen_commit"] = spec["commit"]
        if spec["foundation_locked"]:
            rec["foundation_locked"] = True
            rec["foundation_role"] = "curlet_family_foundation_q4"
        if vid == "CUR-010":
            rec["crystal_material_standard"] = "aurora_opal_gem"
        rec["frozen_artifacts"] = {
            "source_blend_sha256": blend_sha,
            "source_blend_bytes": blend_bytes,
            "source_glb_sha256": glb_sha,
            "source_glb_bytes": glb_bytes,
            "textures": tex_records,
            "approved_render": render_path.relative_to(ROOT).as_posix(),
        }
        write_json(rec_path, rec)

        # Write additive Q4 appearance recipe (legacy CUR-0XX.json untouched)
        q4_id = f"{vid}-q4"
        q4_recipe_ids.append(q4_id)
        base_tex = next((t["path"] for t in tex_records if "BaseColor" in t["path"]), None)
        orm_tex = next((t["path"] for t in tex_records if "ORM" in t["path"]), None)
        eye_tex = next((t["path"] for t in tex_records if "Eye" in t["path"]), None)

        q4_recipe = {
            "boardId": vid,
            "recipeId": q4_id,
            "slug": legacy["slug"],
            "name": rec["name"],
            "family": "curlet",
            "rarity": rec["rarity"],
            "revision": "q4",
            "status": "provisional",
            "humanVisualApproval": "approved_q4",
            "frozenCommit": spec["commit"],
            "foundationLocked": spec["foundation_locked"],
            "curletFamilyFoundation": "assets/creature/variants/curlet/CUR-001-original-curlet-q4/CUR-001-q4-source.glb",
            "baseModel": glb_path.relative_to(ROOT).as_posix(),
            "baseScale": legacy.get("baseScale", 0.72),
            "palette": legacy.get("palette", []),
            "materialPreset": spec["material_preset"],
            "crystalMaterialStandard": "aurora_opal_gem" if vid == "CUR-010" else None,
            "bodyTexture": base_tex,
            "ormTexture": orm_tex,
            "eyeTexture": eye_tex,
            "textures": tex_records,
            "parts": legacy.get("parts", {}),
            "modularObjects": list(qa.get("objects", {}).keys()),
            "sourceBlend": blend_path.relative_to(ROOT).as_posix(),
            "sourceGlb": glb_path.relative_to(ROOT).as_posix(),
            "sourceBlendSha256": blend_sha,
            "sourceGlbSha256": glb_sha,
            "metrics": {
                "totalTris": total_tris,
                "dimsCm": dims,
                "qaPass": True,
                "khronosErrors": kh_issues.get("numErrors", 0),
                "khronosWarnings": kh_issues.get("numWarnings", 0),
            },
        }
        write_json(RECIPES_DIR / f"{q4_id}.json", q4_recipe)

        entries.append(
            {
                "id": vid,
                "name": rec["name"],
                "rarity": rec["rarity"],
                "commit": spec["commit"],
                "foundation_locked": spec["foundation_locked"],
                "badge": spec["badge"],
                "material_preset": spec["material_preset"],
                "source_blend": blend_path.relative_to(ROOT).as_posix(),
                "source_blend_sha256": blend_sha,
                "source_blend_bytes": blend_bytes,
                "source_glb": glb_path.relative_to(ROOT).as_posix(),
                "source_glb_sha256": glb_sha,
                "source_glb_bytes": glb_bytes,
                "q4_recipe": f"assets/creature/appearance-recipes/curlet/{q4_id}.json",
                "approved_render": render_path.relative_to(ROOT).as_posix(),
                "total_tris": total_tris,
                "dims_cm": dims,
                "qa_pass": True,
                "khronos": {
                    "errors": kh_issues.get("numErrors", 0),
                    "warnings": kh_issues.get("numWarnings", 0),
                    "infos": kh_issues.get("numInfos", 0),
                },
                "modular_objects": {
                    name: {
                        "verts": int(obj["verts"]),
                        "tris": int(obj["tris"]),
                        "materials": int(obj["materials"]),
                    }
                    for name, obj in qa.get("objects", {}).items()
                },
                "locked_hashes_file": lock_path.relative_to(ROOT).as_posix() if lock_path.exists() else None,
                "locked_component_count": len(locked_hashes) if isinstance(locked_hashes, dict) else 0,
                "textures": tex_records,
                "render_path": render_path,
            }
        )

    # Update appearance-recipes/curlet/index.json cleanly (keeping legacy recipes intact)
    index_path = RECIPES_DIR / "index.json"
    idx = read_json(index_path)
    idx["revision"] = "q4"
    idx["approvalState"] = "all_10_curlet_q4_human_visually_approved"
    idx["foundationRecipe"] = "CUR-001-q4"
    idx["foundationCommit"] = "e5fa897"
    idx["crystalMaterialStandard"] = "aurora_opal_gem"
    idx["q4Recipes"] = q4_recipe_ids
    write_json(index_path, idx)

    # Write Curlet Q4 approval registry
    registry = {
        "schemaVersion": "1.0.0",
        "family": "curlet",
        "status": "provisional",
        "humanVisualApproval": "all_10_curlet_q4_approved_frozen",
        "notes": "STUDIO/CONTENT status stays provisional per AGENTS.md Rule 2; Q4 source assets are human-visually-approved and frozen for OMP handoff.",
        "curletFamilyFoundation": {
            "id": "CUR-001",
            "revision": "q4",
            "locked": True,
            "commit": "e5fa897",
            "sourceBlend": "assets/creature/variants/curlet/CUR-001-original-curlet-q4/CUR-001-q4-source.blend",
            "sourceGlb": "assets/creature/variants/curlet/CUR-001-original-curlet-q4/CUR-001-q4-source.glb",
            "inheritedComponents": [
                "CUR-010-Q2_body",
                "CUR-010-Q2_eye_l",
                "CUR-010-Q2_eye_r",
                "CUR-010-Q2_mouth",
                "CUR-010-Q2_foot_l",
                "CUR-010-Q2_foot_r",
            ],
            "sockets": [
                "socket_head_top",
                "socket_crown_l",
                "socket_crown_r",
                "socket_face_center",
                "socket_tail_root",
            ],
        },
        "reusableMaterialStandards": {
            "aurora_opal_gem": {
                "libraryFile": "assets/creature/materials/a02-material-library.json",
                "presetKey": "aurora_opal_gem",
                "provenance": "CUR-010 Aurorabloom Q4 Candidate C (commit ce2d01e)",
                "threejsTarget": "MeshPhysicalMaterial (Beer-Lambert transmission 0.88, thickness 0.21, attenuation #b8c4ff@0.22, dispersion 0.28, iridescence 1.0@1.48, clearcoat 1.0)",
            }
        },
        "preservedHistoricalRevisions": [
            {"tag": "A01 frozen body baseline", "commit": "8daa085", "status": "preserved"},
            {"tag": "A02 Curlet R1 initial set", "commit": "c706ba4", "status": "preserved"},
            {"tag": "A02-Q1 Aurorabloom hero crystal study", "commit": "12b39e4", "status": "preserved"},
            {"tag": "A02-Q2 Aurorabloom mochi body + Signature Eyes", "commit": "e7f109b", "status": "preserved"},
            {"tag": "CUR-007 Sporelet R2 closed-eye source", "commit": "e7f109b/r2", "status": "preserved"},
            {"tag": "A02-Q3 Aurorabloom hybrid crystal recovery", "commit": "451acdd", "status": "preserved"},
        ],
        "totals": {
            "variantsApproved": len(entries),
            "qaPassCount": len(entries),
            "khronosCleanCount": len(entries),
            "maxHeightCm": max(float(e["dims_cm"].get("height_z", 0.0)) for e in entries),
            "minTris": min(e["total_tris"] for e in entries),
            "maxTris": max(e["total_tris"] for e in entries),
        },
        "lineupBoard": LINEUP_PATH.relative_to(ROOT).as_posix(),
        "variants": [{k: v for k, v in e.items() if k != "render_path"} for e in entries],
    }
    write_json(REGISTRY_PATH, registry)
    return entries


def build_lineup_board(entries: list[dict]) -> None:
    cols, rows = 5, 2
    card_w, card_h = 468, 520
    gap_x, gap_y = 24, 24
    pad_x, top_h, pad_bottom = 44, 130, 44
    canvas_w = pad_x * 2 + cols * card_w + (cols - 1) * gap_x
    canvas_h = top_h + rows * card_h + (rows - 1) * gap_y + pad_bottom

    canvas = Image.new("RGB", (canvas_w, canvas_h), "#F4EFE6")
    draw = ImageDraw.Draw(canvas)

    f_title = load_font(36, bold=True)
    f_sub = load_font(20, bold=False)
    f_id = load_font(18, bold=True)
    f_name = load_font(25, bold=True)
    f_meta = load_font(15, bold=False)
    f_badge = load_font(14, bold=True)

    draw.text(
        (pad_x, 30),
        "DIORAMATES -- APPROVED CURLET COLLECTION (Q4 FROZEN BASELINE)",
        fill="#22252A",
        font=f_title,
    )
    draw.text(
        (pad_x, 80),
        "10 / 10 Human Visually Approved  |  Locked Foundation: CUR-001 Q4  |  Gemstone Standard: aurora_opal_gem (CUR-010 Candidate C)",
        fill="#575B62",
        font=f_sub,
    )

    for idx, entry in enumerate(entries):
        r = idx // cols
        c = idx % cols
        x0 = pad_x + c * (card_w + gap_x)
        y0 = top_h + r * (card_h + gap_y)
        x1 = x0 + card_w
        y1 = y0 + card_h

        border_col = "#B7791F" if entry["id"] in ("CUR-001", "CUR-010") else "#D7D0C4"
        border_w = 3 if entry["id"] in ("CUR-001", "CUR-010") else 2
        draw.rounded_rectangle([x0, y0, x1, y1], radius=18, fill="#FFFFFF", outline=border_col, width=border_w)

        img_box_h = 356
        img_pad = 12
        img_target_w = card_w - img_pad * 2
        img_target_h = img_box_h - img_pad
        src = Image.open(entry["render_path"]).convert("RGB")
        # Crop subtle center-square framing keeping full head/crown/feet
        sw, sh = src.size
        crop_side = min(sw, sh)
        left = (sw - crop_side) // 2
        top = (sh - crop_side) // 2
        cropped = src.crop((left, top, left + crop_side, top + crop_side))
        cropped.thumbnail((img_target_w, img_target_h), Image.Resampling.LANCZOS)

        panel_bg = Image.new("RGB", (img_target_w, img_target_h), "#ECE8DF")
        ox = (img_target_w - cropped.width) // 2
        oy = (img_target_h - cropped.height) // 2
        panel_bg.paste(cropped, (ox, oy))
        canvas.paste(panel_bg, (x0 + img_pad, y0 + img_pad))

        # Top-right LOCKED pill
        draw.rounded_rectangle([x1 - 102, y0 + 20, x1 - 20, y0 + 44], radius=10, fill="#245C45")
        draw.text((x1 - 92, y0 + 24), "APPROVED", fill="#FFFFFF", font=f_badge)

        # Optional feature pill at top-left
        if entry["badge"]:
            pill_bg = "#7D4E1D" if entry["id"] == "CUR-010" else "#3C4B5C"
            bw = int(draw.textlength(entry["badge"], font=f_badge)) + 18
            draw.rounded_rectangle([x0 + 20, y0 + 20, x0 + 20 + bw, y0 + 44], radius=10, fill=pill_bg)
            draw.text((x0 + 29, y0 + 24), entry["badge"], fill="#FFFFFF", font=f_badge)

        # Card footer metadata
        ty = y0 + img_box_h + 10
        rarity = entry["rarity"].lower()
        r_fg, r_bg = RARITY_COLORS.get(rarity, ("#333333", "#EAEAEA"))
        r_label = rarity.upper()
        rw = int(draw.textlength(r_label, font=f_badge)) + 18

        draw.text((x0 + 18, ty), f"{entry['id']}  [{entry['commit']}]", fill="#666A73", font=f_id)
        draw.rounded_rectangle([x1 - 18 - rw, ty - 2, x1 - 18, ty + 22], radius=10, fill=r_bg)
        draw.text((x1 - 18 - rw + 9, ty + 2), r_label, fill=r_fg, font=f_badge)

        draw.text((x0 + 18, ty + 28), entry["name"], fill="#1E2126", font=f_name)

        h_cm = entry["dims_cm"].get("height_z", 0.0)
        w_cm = entry["dims_cm"].get("width_x", 0.0)
        draw.text(
            (x0 + 18, ty + 68),
            f"H: {h_cm:.1f} cm  |  W: {w_cm:.1f} cm  |  Tris: {entry['total_tris']:,}",
            fill="#4B5058",
            font=f_meta,
        )
        draw.text(
            (x0 + 18, ty + 92),
            f"Mat: {entry['material_preset']} | QA: PASS | glTF: 0 err/0 warn",
            fill="#5D646E",
            font=f_meta,
        )

    LINEUP_PATH.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(LINEUP_PATH, optimize=True)


def main() -> None:
    entries = build_freeze()
    build_lineup_board(entries)
    print(f"Froze {len(entries)} Curlet Q4 variants.")
    print(f"Registry: {REGISTRY_PATH.relative_to(ROOT).as_posix()}")
    print(f"Lineup board: {LINEUP_PATH.relative_to(ROOT).as_posix()}")
    for e in entries:
        print(
            f"  {e['id']} | {e['name']:16s} | {e['rarity']:9s} | {e['commit']} | "
            f"{e['total_tris']:6d} tris | H={e['dims_cm']['height_z']:.2f} cm | glb={e['source_glb_sha256'][:12]}"
        )


if __name__ == "__main__":
    main()
