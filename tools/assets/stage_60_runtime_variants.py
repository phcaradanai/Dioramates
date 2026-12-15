"""Stage all 60 creature variant GLBs into public/assets/creature/variants/<family>/,
populate content/creatures/families.json with all 60 NativeVariantDef entries,
and emit reports/art-production/runtime-60-variants-manifest.json.

Uses the 52 approved Q4 models and eight provisional Grubbin R2 models.
Strictly read-only over all source .blend and .glb files.
"""

from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST_60 = ROOT / "reports/art-production/a02-r2-complete-60-collection-manifest.json"
CURLET_REG = ROOT / "reports/art-production/curlet-q4-approval-registry.json"
PIPKIN_REG = ROOT / "reports/art-production/pipkin-q4-approval-registry.json"
PUDDLIM_REG = ROOT / "reports/art-production/puddlim-q4-approval-registry.json"
FAMILIES_JSON = ROOT / "content/creatures/families.json"
OUT_RUNTIME_DIR = ROOT / "public/assets/creature/variants"
OUT_MANIFEST = ROOT / "reports/art-production/runtime-60-variants-manifest.json"


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for ch in iter(lambda: f.read(65536), b""):
            h.update(ch)
    return h.hexdigest()


def read_json(p: Path) -> dict:
    return json.loads(p.read_text(encoding="utf-8-sig"))


def main() -> None:
    m60 = read_json(MANIFEST_60)
    cur_reg = read_json(CURLET_REG)
    pip_reg = read_json(PIPKIN_REG)
    pud_reg = read_json(PUDDLIM_REG)
    families_doc = read_json(FAMILIES_JSON)

    cur_by_id = {v["id"]: v for v in cur_reg["variants"]}
    frozen = {"noctule": read_json(ROOT / "reports/art-production/noctule-q4-approval-registry.json"), "nimbus": read_json(ROOT / "reports/art-production/nimbus-q4-approval-registry.json"), "puddlim": pud_reg, "cinderpuff": read_json(ROOT / "reports/art-production/cinderpuff-q4-approval-registry.json")}
    frozen_by_id = {v["id"]: v for registry in frozen.values() for v in registry["variants"]}
    pip09_info = pip_reg["pipkinFamilyFoundation"]

    pipkin = families_doc["families"]["pipkin"]["variants"]
    for fam_id in families_doc["families"]:
        families_doc["families"][fam_id]["variants"] = {}

    staged_entries = []
    for entry in m60["creatures"]:
        vid = entry["id"]
        fam = entry["family"]
        recipe_base = read_json(ROOT / f"assets/creature/appearance-recipes/{fam}/{vid}.json")

        if fam == "curlet":
            cinfo = cur_by_id[vid]
            q4_rec = read_json(ROOT / cinfo["q4_recipe"])
            approval = "approved"
            revision = "q4"
            commit = cinfo["commit"]
            src_blend = cinfo["source_blend"]
            src_glb = cinfo["source_glb"]
            mat_preset = cinfo["material_preset"]
            label = cinfo["name"]
            rarity = cinfo["rarity"]
            slug = q4_rec["slug"]
        elif vid == "PIP-009":
            q4_rec = read_json(ROOT / "assets/creature/appearance-recipes/pipkin/PIP-009-q4.json")
            approval = "approved"
            revision = "q4"
            commit = "11e859b"
            src_blend = pip09_info["sourceBlend"]
            src_glb = pip09_info["sourceGlb"]
            mat_preset = q4_rec.get("materialPreset", "aurora_opal_gem")
            label = pip09_info["name"]
            rarity = q4_rec["rarity"]
            slug = q4_rec["slug"]
        elif fam == "pipkin" and vid in {f"PIP-{i:03}" for i in range(1, 9)}:
            # Keep the approved Q4 bindings during full restaging.
            candidate = pipkin[vid]
            approval = pip_reg["status"]
            revision = "q4"
            commit = candidate["commit"]
            src_blend = candidate["sourceBlend"]
            src_glb = candidate["sourceGlb"]
            mat_preset = candidate["materialPreset"]
            label = candidate["label"]
            rarity = candidate["rarity"]
            slug = candidate["slug"]
        elif fam in frozen:
            pinfo = frozen_by_id[vid]
            approval = frozen[fam]["status"]
            revision = pinfo["revision"] if fam in ("cinderpuff","nimbus","noctule") else "q4"
            commit = pinfo["commit"]
            src_blend = pinfo["sourceBlend"]
            src_glb = pinfo["sourceGlb"]
            mat_preset = pinfo["materialPreset"]
            label = pinfo["name"]
            rarity = pinfo["rarity"]
            slug = pinfo["slug"]
        else:
            approval = "provisional"
            revision = "r2"
            commit = "r2-baseline"
            vdir = Path(entry["dir"])
            src_blend = (vdir / f"{vid}-r2-source.blend").as_posix()
            src_glb = (vdir / f"{vid}-r2-source.glb").as_posix()
            mat_preset = recipe_base.get("materialPreset", "matte_vinyl")
            label = recipe_base["name"]
            rarity = recipe_base["rarity"]
            slug = recipe_base["slug"]

        src_glb_path = ROOT / src_glb
        if not src_glb_path.exists():
            raise FileNotFoundError(f"Missing source GLB for {vid}: {src_glb_path}")

        dst_dir = OUT_RUNTIME_DIR / fam
        dst_dir.mkdir(parents=True, exist_ok=True)
        dst_glb_path = dst_dir / f"{vid}.runtime.glb"
        if fam == "pipkin":
            locked = pip_reg["modelFreeze"]["sha256"]
            for rel in (src_blend, src_glb):
                if sha256_file(ROOT / rel) != locked[rel]:
                    raise ValueError(f"Frozen Pipkin file changed: {rel}")
            if locked[dst_glb_path.relative_to(ROOT).as_posix()] != locked[src_glb]:
                raise ValueError(f"Frozen Pipkin binding changed: {vid}")
        elif fam in frozen:
            locked = frozen[fam]["modelFreeze"]["sha256"]
            for rel in (src_blend, src_glb):
                if sha256_file(ROOT / rel) != locked[rel]:
                    raise ValueError(f"Frozen {fam} file changed: {rel}")
            if locked[dst_glb_path.relative_to(ROOT).as_posix()] != locked[src_glb]:
                raise ValueError(f"Frozen {fam} binding changed: {vid}")
        if not dst_glb_path.exists() or sha256_file(dst_glb_path) != sha256_file(src_glb_path):
            shutil.copy2(src_glb_path, dst_glb_path)

        magic = dst_glb_path.read_bytes()[:4]
        if magic != b"glTF":
            raise ValueError(f"Invalid GLB header in {dst_glb_path}: {magic!r}")

        runtime_rel = dst_glb_path.relative_to(ROOT / "public").as_posix()
        families_doc["families"][fam]["variants"][vid] = {
            "id": vid,
            "slug": slug,
            "label": label,
            "rarity": rarity,
            "approval": approval,
            "glb": runtime_rel,
            "sourceGlb": src_glb,
            "sourceBlend": src_blend,
            "materialPreset": mat_preset,
            "commit": commit,
        }

        staged_entries.append(
            {
                "id": vid,
                "name": label,
                "slug": slug,
                "family": fam,
                "rarity": rarity,
                "approval": approval,
                "revision": revision,
                "commit": commit,
                "materialPreset": mat_preset,
                "sourceBlend": src_blend,
                "sourceGlb": src_glb,
                "sourceGlbSha256": sha256_file(src_glb_path),
                "runtimeGlb": f"public/{runtime_rel}",
                "runtimeGlbUrl": runtime_rel,
                "runtimeGlbBytes": dst_glb_path.stat().st_size,
                "qaPass": entry.get("qa_pass", True),
                "khronosErrors": entry.get("khronos_err", 0),
                "khronosWarnings": entry.get("khronos_warn", 0),
            }
        )

    FAMILIES_JSON.write_text(json.dumps(families_doc, indent=2) + "\n", encoding="utf-8")

    approved_count = sum(1 for e in staged_entries if e["approval"] == "approved")
    provisional_count = sum(1 for e in staged_entries if e["approval"] == "provisional")
    OUT_MANIFEST.write_text(
        json.dumps(
            {
                "schemaVersion": "1.0.0",
                "totals": {
                    "totalVariants": len(staged_entries),
                    "approvedCount": approved_count,
                    "provisionalCount": provisional_count,
                },
                "variants": staged_entries,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"Staged {len(staged_entries)} runtime GLBs ({approved_count} approved, {provisional_count} provisional).")


if __name__ == "__main__":
    main()
