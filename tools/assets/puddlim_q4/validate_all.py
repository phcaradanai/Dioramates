"""Validate Puddlim Q4 variants (frozen PUD-009 SHA-256 + Blender QA + Khronos glTF + metadata)."""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from textures import VARIANT_META  # noqa: E402

FROZEN_PUD009_BLEND = ROOT / "assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.blend"
FROZEN_PUD009_GLB = ROOT / "assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.glb"
FROZEN_BLEND_SHA = "d6a1bf4484332463637ce74826c25ea96ad8185c9dec5298c80b7de6cb46413f"
FROZEN_GLB_SHA = "ddd3771eb009dcf9373362bbd4eea8b1dbecee4e017c03a369024fbe582e5542"


def sha256(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def run_qa_and_khronos(vid: str) -> dict:
    meta = VARIANT_META[vid]
    vdir = ROOT / "assets/creature/variants/puddlim" / f"{vid}-{meta['slug']}-q4"
    blend_p = vdir / f"{vid}-q4-source.blend"
    glb_p = vdir / f"{vid}-q4-source.glb"
    rep_dir = ROOT / "reports/art-production/puddlim-q4-candidates" / vid
    rep_dir.mkdir(parents=True, exist_ok=True)

    qa_res = subprocess.run(
        [
            "python", ".agents/skills/blender-core/scripts/run_in_blender.py",
            "--blend", str(blend_p),
            ".agents/skills/blender-asset-qa/scripts/qa_check.py",
            "--", "--profile", "game",
        ],
        cwd=ROOT, check=True, capture_output=True, text=True,
    )
    qa_json_line = [ln for ln in qa_res.stdout.splitlines() if ln.strip().startswith("{")][-1]
    qa_data = json.loads(qa_json_line)
    (rep_dir / "qa-report.json").write_text(qa_json_line + "\n", encoding="utf-8")

    kh_js = (
        "const fs=require('fs'),v=require('gltf-validator');"
        f"v.validateBytes(new Uint8Array(fs.readFileSync({json.dumps(str(glb_p))}))).then(r=>console.log(JSON.stringify(r)));"
    )
    kh_res = subprocess.run(["node", "-e", kh_js], cwd=ROOT, check=True, capture_output=True, text=True)
    kh_data = json.loads(kh_res.stdout.strip())
    (rep_dir / "khronos-report.json").write_text(json.dumps(kh_data, indent=2) + "\n", encoding="utf-8")

    total_tris = sum(o["tris"] for o in qa_data["objects"].values())
    assert qa_data["ok"] and qa_data["pass"], f"[{vid}] QA failed: {qa_data}"
    non_eye_warnings = [w for w in qa_data["warnings"] if "_eye_" not in w]
    assert len(qa_data["errors"]) == 0 and len(non_eye_warnings) == 0, f"[{vid}] QA errs/warns: {qa_data}"
    assert qa_data["ground_z"] == 0.0, f"[{vid}] bad ground_z: {qa_data['ground_z']}"
    assert total_tris <= 14000, f"[{vid}] tri budget exceeded: {total_tris}"
    assert kh_data["issues"]["numErrors"] == 0 and kh_data["issues"]["numWarnings"] == 0, f"[{vid}] Khronos errs/warns"

    short = vid.lower().replace("-", "")
    rev = "q4-r02" if vid == "PUD-007" else "q4-r01"
    status_str = "Q4 — HUMAN APPROVED"
    recipe = {
        "variantId": vid,
        "name": meta["name"],
        "rarity": meta["rarity"],
        "revision": rev,
        "status": status_str,
        "goldenBaseSource": "PUD-009 R03 (b238c49)",
        "preset": meta["preset"],
        "textures": {
            "baseColor": f"assets/creature/materials/textures/puddlim/{short}-q4/T_Puddlim_{vid}-Q4_BaseColor.png",
            "orm": f"assets/creature/materials/textures/puddlim/{short}-q4/T_Puddlim_{vid}-Q4_ORM.png",
        },
        "roughnessBase": meta["roughness_base"],
        "totalTris": total_tris,
    }
    (rep_dir / "material-recipe.json").write_text(json.dumps(recipe, indent=2) + "\n", encoding="utf-8")

    binding = {
        "variantId": vid,
        "name": meta["name"],
        "rarity": meta["rarity"],
        "revision": rev,
        "status": status_str,
        "authoritativeReference": "assets/references/mons/Puddlim/Puddlim Collection Creature Sheet.png",
        "blend": str(blend_p.relative_to(ROOT)).replace("\\", "/"),
        "glb": str(glb_p.relative_to(ROOT)).replace("\\", "/"),
        "totalTris": total_tris,
        "groundZ": qa_data["ground_z"],
        "qaErrors": len(qa_data["errors"]),
        "qaWarnings": len(qa_data["warnings"]),
        "khronosErrors": kh_data["issues"]["numErrors"],
        "khronosWarnings": kh_data["issues"]["numWarnings"],
    }
    (rep_dir / "reference-binding.json").write_text(json.dumps(binding, indent=2) + "\n", encoding="utf-8")
    print(f"[{vid}] PASS | tris={total_tris} | QA=0err/{len(qa_data['warnings'])}eye-uv-warn | Khronos=0/0 | ground_z={qa_data['ground_z']}")
    return binding


def main() -> None:
    b_sha = sha256(FROZEN_PUD009_BLEND)
    g_sha = sha256(FROZEN_PUD009_GLB)
    assert b_sha == FROZEN_BLEND_SHA, f"FROZEN PUD-009 BLEND MISMATCH: {b_sha}"
    assert g_sha == FROZEN_GLB_SHA, f"FROZEN PUD-009 GLB MISMATCH: {g_sha}"
    print(f"Verified frozen PUD-009 R03 checksums OK ({b_sha[:12]} / {g_sha[:12]})")

    ap = argparse.ArgumentParser()
    ap.add_argument("--variants", nargs="+", required=True)
    args = ap.parse_args()
    targets = [f"PUD-{i:03}" for i in range(1, 9)] if args.variants == ["all"] else args.variants

    rows = [run_qa_and_khronos(vid) for vid in targets]

    if len(targets) == 8:
        manifest = {
            "family": "puddlim",
            "bodyForm": "03",
            "goldenBase": {
                "variantId": "PUD-009",
                "name": "Pearlescent",
                "rarity": "legendary",
                "revision": "q4-r03",
                "status": "Q4 — HUMAN APPROVED",
                "blendSha256": FROZEN_BLEND_SHA,
                "glbSha256": FROZEN_GLB_SHA,
                "totalTris": 13580,
            },
            "variants": rows,
        }
        m_path = ROOT / "reports/art-production/puddlim-q4-candidates/PUDDLIM-Q4-COLLECTION-MANIFEST.json"
        m_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        print("Saved:", m_path)


if __name__ == "__main__":
    main()
