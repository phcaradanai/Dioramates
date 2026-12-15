"""Validate every variant in an R2 family folder (Blender QA + Khronos glTF + component-record.json).

Usage:
  python tools/assets/validate_family_r2.py <family>
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FAMILY = sys.argv[1].lower()
FAM_DIR = ROOT / "assets" / "creature" / "variants" / FAMILY
RUN_BLENDER = ROOT / ".agents" / "skills" / "blender-core" / "scripts" / "run_in_blender.py"
QA_SCRIPT = ROOT / ".agents" / "skills" / "blender-asset-qa" / "scripts" / "qa_check.py"


def main():
    r2_dirs = sorted(d for d in FAM_DIR.iterdir() if d.is_dir() and (d.name.endswith("-r2") or d.name.endswith("-q4")))
    summary = []
    for d in r2_dirs:
        blends = list(d.glob("*-source.blend"))
        glbs = list(d.glob("*-source.glb"))
        if not blends or not glbs:
            continue
        blend, glb = blends[0], glbs[0]
        # 1. Get mesh names cleanly via Blender
        res_names = subprocess.run(
            ["python", str(RUN_BLENDER), "--blend", str(blend), "--expr",
             "import bpy, json; print('@@OBJS@@'+json.dumps([o.name for o in bpy.data.objects if o.type=='MESH']))"],
            capture_output=True, text=True, check=True, env={"PYTHONDONTWRITEBYTECODE": "1", **__import__("os").environ},
        )
        line = next(l for l in res_names.stdout.splitlines() if l.startswith("@@OBJS@@"))
        objs = json.loads(line[len("@@OBJS@@"):])

        # 2. Full-object QA check
        res_qa = subprocess.run(
            ["python", str(RUN_BLENDER), "--blend", str(blend), str(QA_SCRIPT), "--", "--profile", "game", "--objects", *objs],
            capture_output=True, text=True, check=True, env={"PYTHONDONTWRITEBYTECODE": "1", **__import__("os").environ},
        )
        qa_text = res_qa.stdout.strip().splitlines()[-1]
        (d / "qa-report.json").write_text(qa_text, encoding="utf-8")
        qa = json.loads(qa_text)

        # 3. Khronos glTF Validator
        kh_cmd = (
            f"const fs=require('fs'), v=require('gltf-validator');"
            f"v.validateBytes(new Uint8Array(fs.readFileSync({json.dumps(str(glb))}))).then(r=>{{"
            f"fs.writeFileSync({json.dumps(str(d / 'khronos-report.json'))}, JSON.stringify(r,null,2));"
            f"console.log('@@KH@@'+JSON.stringify({{err:r.issues.numErrors,warn:r.issues.numWarnings,info:r.issues.numInfos}}));}});"
        )
        res_kh = subprocess.run(["node", "-e", kh_cmd], capture_output=True, text=True, check=True)
        kline = next(l for l in res_kh.stdout.splitlines() if l.startswith("@@KH@@"))
        kh = json.loads(kline[len("@@KH@@"):])

        hashes_p = d / "locked-component-hashes.json"
        hashes = json.loads(hashes_p.read_text(encoding="utf-8")) if hashes_p.exists() else {}

        rec = {
            "id": d.name[:7],
            "dir": str(d.relative_to(ROOT)).replace("\\", "/"),
            "family": FAMILY,
            "status": "provisional",
            "approval_state": "awaiting_human_visual_review",
            "locked_count": hashes.get("locked_count", 0),
            "all_locked_identical": hashes.get("all_locked_components_identical", False),
            "qa_pass": qa["pass"],
            "qa_errors": qa["errors"],
            "qa_ground_z": qa["ground_z"],
            "qa_zfight": len(qa["zfighting"]),
            "qa_b2b": len(qa["back_to_back"]),
            "qa_floating": len(qa["floating"]),
            "khronos_err": kh["err"],
            "khronos_warn": kh["warn"],
            "khronos_info": kh["info"],
        }
        (d / "validation-summary.json").write_text(json.dumps(rec, indent=2), encoding="utf-8")
        summary.append(rec)
        print(f"{rec['id']} | lock={rec['locked_count']}/{rec['all_locked_identical']} | qa={rec['qa_pass']} err={len(rec['qa_errors'])} z={rec['qa_ground_z']} zf={rec['qa_zfight']} b2b={rec['qa_b2b']} | kh={rec['khronos_err']}e/{rec['khronos_warn']}w/{rec['khronos_info']}i")

    out_sum = ROOT / "assets" / "creature" / "collection-boards" / FAMILY / "r2" / "validation-summary.json"
    out_sum.parent.mkdir(parents=True, exist_ok=True)
    out_sum.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    assert all(r["qa_pass"] and r["khronos_err"] == 0 and r["khronos_warn"] == 0 and r["all_locked_identical"] for r in summary), "Validation gate failed!"
    print(f"ALL {len(summary)} {FAMILY.upper()} R2 VARIANTS PASSED VALIDATION")


if __name__ == "__main__":
    main()
