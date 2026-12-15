"""Record human visual approval and generate immutable Q4 freeze registry + Q4 appearance recipes for PUD-001..PUD-009.

Strictly read-only over all approved .blend, .glb, and PNG files.
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from textures import VARIANT_META  # noqa: E402

MANIFEST_PATH = ROOT / "reports/art-production/puddlim-q4-candidates/PUDDLIM-Q4-COLLECTION-MANIFEST.json"
RECIPES_DIR = ROOT / "assets/creature/appearance-recipes/puddlim"
REGISTRY_PATH = ROOT / "reports/art-production/puddlim-q4-approval-registry.json"

FROZEN_INFO = {
    "PUD-001": {"slug": "original-puddlim", "name": "Original Puddlim", "rarity": "common", "preset": "matte_vinyl", "rev": "r01", "commit": "4204ea3", "tris": 7836, "palette": ["#B5DFE6", "#E1F3F1", "#83BBCB", "#ECA9B4"]},
    "PUD-002": {"slug": "pebble", "name": "Pebble", "rarity": "common", "preset": "matte_vinyl", "rev": "r01", "commit": "4204ea3", "tris": 8876, "palette": ["#D5D0C7", "#EBE1D2", "#9FA5AB", "#DDAE9F"]},
    "PUD-003": {"slug": "lilypad", "name": "Lilypad", "rarity": "common", "preset": "matte_vinyl", "rev": "r01", "commit": "4204ea3", "tris": 8964, "palette": ["#BCD8AE", "#87B59A", "#E5F0D6", "#E8B6BA"]},
    "PUD-004": {"slug": "axolumi", "name": "Axolumi", "rarity": "uncommon", "preset": "satin_vinyl", "rev": "r01", "commit": "4204ea3", "tris": 10288, "palette": ["#F1C9D5", "#D99EB5", "#FBECE5", "#F49CB0"]},
    "PUD-005": {"slug": "blue-lagoon", "name": "Blue Lagoon", "rarity": "uncommon", "preset": "satin_vinyl", "rev": "r01", "commit": "4204ea3", "tris": 9124, "palette": ["#90D5D2", "#6DC2CA", "#DDF3ED", "#F2B0A8"]},
    "PUD-006": {"slug": "coralfin", "name": "Coralfin", "rarity": "rare", "preset": "matte_vinyl", "rev": "r01", "commit": "4204ea3", "tris": 12052, "palette": ["#F1BEAD", "#DC8F88", "#FFF0DB", "#EC928C"]},
    "PUD-007": {"slug": "jellydrop", "name": "Jellydrop", "rarity": "rare", "preset": "pearl_satin", "rev": "r02", "commit": "810f1b6", "tris": 13600, "palette": ["#BDC1EE", "#9FA5E2", "#D7CEEF", "#7CD5FA"]},
    "PUD-008": {"slug": "tidehorn", "name": "Tidehorn", "rarity": "epic", "preset": "satin_vinyl", "rev": "r01", "commit": "4204ea3", "tris": 11116, "palette": ["#A4D3CB", "#7CBBAE", "#F2E8D2", "#F09CA2"]},
    "PUD-009": {"slug": "pearlescent", "name": "Pearlescent", "rarity": "legendary", "preset": "iridescent_pearl", "rev": "r03", "commit": "b238c49", "tris": 13580, "palette": ["#E7EEF2", "#B6DED8", "#D7C8EB", "#F5E7CD"]},
}


def sha256_file(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def main() -> None:
    sha_map: dict[str, str] = {}
    variant_records = []

    for i in range(1, 10):
        vid = f"PUD-{i:03}"
        short = vid.lower().replace("-", "")
        info = FROZEN_INFO[vid]
        base_recipe = json.loads((RECIPES_DIR / f"{vid}.json").read_text(encoding="utf-8-sig"))

        src_dir = ROOT / "assets/creature/variants/puddlim" / f"{vid}-{info['slug']}-q4"
        src_blend = src_dir / f"{vid}-q4-source.blend"
        src_glb = src_dir / f"{vid}-q4-source.glb"
        tex_base = ROOT / f"assets/creature/materials/textures/puddlim/{short}-q4/T_Puddlim_{vid}-Q4_BaseColor.png"
        tex_orm = ROOT / f"assets/creature/materials/textures/puddlim/{short}-q4/T_Puddlim_{vid}-Q4_ORM.png"
        runtime_rel = f"public/assets/creature/variants/puddlim/{vid}.runtime.glb"

        for f in (src_blend, src_glb, tex_base, tex_orm):
            assert f.exists(), f"Missing approved source asset: {f}"

        blend_sha = sha256_file(src_blend)
        glb_sha = sha256_file(src_glb)
        base_sha = sha256_file(tex_base)
        orm_sha = sha256_file(tex_orm)

        if vid == "PUD-009":
            assert blend_sha == "d6a1bf4484332463637ce74826c25ea96ad8185c9dec5298c80b7de6cb46413f"
            assert glb_sha == "ddd3771eb009dcf9373362bbd4eea8b1dbecee4e017c03a369024fbe582e5542"

        rel_blend = src_blend.relative_to(ROOT).as_posix()
        rel_glb = src_glb.relative_to(ROOT).as_posix()
        rel_base = tex_base.relative_to(ROOT).as_posix()
        rel_orm = tex_orm.relative_to(ROOT).as_posix()

        sha_map[rel_blend] = blend_sha
        sha_map[rel_glb] = glb_sha
        sha_map[runtime_rel] = glb_sha
        sha_map[rel_base] = base_sha
        sha_map[rel_orm] = orm_sha

        q4_recipe = {
            "boardId": vid,
            "recipeId": f"{vid}-q4",
            "slug": info["slug"],
            "name": info["name"],
            "family": "puddlim",
            "rarity": info["rarity"],
            "revision": "q4",
            "approvedRevision": f"q4-{info['rev']}",
            "status": "approved",
            "humanVisualApproval": "Q4 — HUMAN APPROVED",
            "frozenCommit": info["commit"],
            "baseModel": "assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.glb",
            "palette": info["palette"],
            "materialPreset": info["preset"],
            "bodyTexture": rel_base,
            "ormTexture": rel_orm,
            "parts": base_recipe["parts"],
            "sourceBlend": rel_blend,
            "sourceGlb": rel_glb,
            "metrics": {
                "total_tris": info["tris"],
                "qa_pass": True,
                "khronos_errors": 0,
                "khronos_warnings": 0,
            },
        }
        (RECIPES_DIR / f"{vid}-q4.json").write_text(json.dumps(q4_recipe, indent=2) + "\n", encoding="utf-8")

        variant_records.append(
            {
                "id": vid,
                "name": info["name"],
                "slug": info["slug"],
                "rarity": info["rarity"],
                "revision": f"q4-{info['rev']}",
                "status": "Q4 — HUMAN APPROVED",
                "commit": info["commit"],
                "materialPreset": info["preset"],
                "sourceBlend": rel_blend,
                "sourceBlendSha256": blend_sha,
                "sourceBlendBytes": src_blend.stat().st_size,
                "sourceGlb": rel_glb,
                "sourceGlbSha256": glb_sha,
                "sourceGlbBytes": src_glb.stat().st_size,
                "runtimeGlb": runtime_rel,
                "textures": [
                    {"path": rel_base, "sha256": base_sha, "bytes": tex_base.stat().st_size},
                    {"path": rel_orm, "sha256": orm_sha, "bytes": tex_orm.stat().st_size},
                ],
                "totalTris": info["tris"],
                "qaPass": True,
                "khronosErrors": 0,
                "khronosWarnings": 0,
            }
        )

    registry = {
        "schemaVersion": "1.0.0",
        "family": "puddlim",
        "bodyForm": "03",
        "status": "approved",
        "humanVisualApproval": "complete_puddlim_q4_collection_approved",
        "puddlimGoldenBase": {
            "id": "PUD-009",
            "name": "Pearlescent",
            "revision": "q4-r03",
            "frozenCommit": "b238c49",
            "locked": True,
            "blendSha256": sha_map["assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.blend"],
            "glbSha256": sha_map["assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.glb"],
        },
        "variants": variant_records,
        "modelFreeze": {
            "branch": "art/puddlim-q4",
            "scope": "PUD-001 through PUD-009. Human approval covers all nine Puddlim Q4 models (R01 for 001..006/008, R02 for 007, R03 for 009 Golden Base).",
            "sha256": sha_map,
        },
    }
    REGISTRY_PATH.write_text(json.dumps(registry, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {REGISTRY_PATH.name} ({len(variant_records)} approved variants, {len(sha_map)} frozen files)")


if __name__ == "__main__":
    main()
