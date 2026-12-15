"""Automated per-variant Khronos glTF validation runner for recovery batches."""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VARIANTS_REC = ROOT / "assets" / "creature" / "variants-recovery"


def validate_family(family: str):
    fdir = VARIANTS_REC / family
    if not fdir.exists():
        print(f"MISSING {fdir}")
        sys.exit(1)
    glbs = sorted(fdir.glob("*/*-source.glb"))
    print(f"Validating {len(glbs)} GLBs for {family}...")
    script = (
        "const v=require('gltf-validator'); const fs=require('fs'); const path=require('path');"
        "const glbs=" + json.dumps([str(g) for g in glbs]) + ";"
        "(async()=>{ let errs=0, warns=0; for(const g of glbs){"
        "const r=await v.validateBytes(new Uint8Array(fs.readFileSync(g)));"
        "fs.writeFileSync(path.join(path.dirname(g),'khronos-report.json'), JSON.stringify(r,null,2));"
        "errs+=r.issues.numErrors; warns+=r.issues.numWarnings;"
        "console.log(path.basename(g), 'err='+r.issues.numErrors, 'warn='+r.issues.numWarnings, 'info='+r.issues.numInfos);"
        "} console.log('TOTAL err='+errs, 'warn='+warns); process.exit(errs>0||warns>0?1:0); })();"
    )
    res = subprocess.run(["node", "-e", script], cwd=ROOT)
    sys.exit(res.returncode)


if __name__ == "__main__":
    validate_family(sys.argv[1])
