"""Deterministic 60-creature best-candidate inventory (ZERO model modifications).

Verifies on disk that every selected best_source_blend, best_source_glb, and
best_preview_png actually exists. Never defaults to the latest revision.
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OLD_VAR = ROOT / "assets" / "creature" / "variants"
REC_VAR = ROOT / "assets" / "creature" / "variants-recovery"
OUT = ROOT / "reports" / "art-production" / "visual-regression-best-candidate-inventory.json"

MANIFEST = json.loads((ROOT / "assets/creature/collection-boards/a02-reference-manifest.json").read_text(encoding="utf-8"))


def find_old_dir(fam: str, vid: str) -> Path:
    matches = [p for p in (OLD_VAR / fam).glob(f"{vid}-*") if "q1" not in p.name and "q2" not in p.name]
    if not matches:
        raise FileNotFoundError(f"Old dir missing for {fam}/{vid}")
    return matches[0]


def find_rec_dir(fam: str, vid: str) -> Path:
    matches = list((REC_VAR / fam).glob(f"{vid}-*"))
    if not matches:
        raise FileNotFoundError(f"Rec dir missing for {fam}/{vid}")
    return matches[0]


def rel(p: Path) -> str:
    return str(p.relative_to(ROOT)).replace("\\", "/")


def main():
    entries = []
    # Collect authoritative metadata from existing manifest / build-meta
    meta_by_id = {}
    for fam in ("curlet", "pipkin", "puddlim", "cinderpuff", "nimbus", "noctule", "grubbin"):
        for mp in sorted((REC_VAR / fam).glob("*/build-meta.json")):
            m = json.loads(mp.read_text(encoding="utf-8"))
            meta_by_id[m["id"]] = (fam, m)

    for vid in sorted(meta_by_id.keys()):
        fam, m = meta_by_id[vid]
        old_dir = find_old_dir(fam, vid)
        rec_dir = find_rec_dir(fam, vid)

        old_blend = old_dir / f"{vid}-source.blend"
        old_glb = old_dir / f"{vid}-source.glb"
        old_prev = old_dir / "previews" / f"{vid}-render-three-quarter.png"
        if not old_prev.exists():
            old_prev = old_dir / "previews" / f"{vid}-reference-vs-3d.png"

        rec_blend = rec_dir / f"{vid}-source.blend"
        rec_glb = rec_dir / f"{vid}-source.glb"
        rec_prev = rec_dir / "previews" / f"{vid}-34.png"

        # Default component locks (conservative: preserve working parts)
        locks = {
            "body_geometry": "LOCKED",
            "proportions": "LOCKED",
            "facial_identity": "LOCKED",
            "eyes": "LOCKED",
            "feet": "LOCKED",
            "native_anatomy": "LOCKED",
            "surface_patterns": "LOCKED",
            "materials": "LOCKED",
            "uv_layout": "LOCKED",
            "sockets": "LOCKED",
        }
        rejected = []

        if vid == "CUR-001":
            best_commit = "8daa085"
            best_blend = ROOT / "assets/creature/curlet-hero.blend"
            best_glb = ROOT / "assets/creature/curlet-hero.glb"
            best_prev = old_prev
            rejected = [f"a20c77e ({rel(rec_glb)})"]
            reg_note = "a20c77e ignored KEEP and rebuilt body as a taller SDF egg with tall legs, small round eyes, and lost sprout curl."
        elif vid == "CUR-010":
            q2_dir = OLD_VAR / "curlet" / "CUR-010-aurorabloom-q2"
            best_commit = "e7f109b"
            best_blend = q2_dir / "CUR-010-q2-source.blend"
            best_glb = q2_dir / "CUR-010-q2-source.glb"
            best_prev = ROOT / "assets/creature/collection-boards/curlet/q2/cur010-q2-reference-matched.png"
            locks.update({
                "native_anatomy": "REFINE",     # crystal-lotus petal width/faceting, crystal tail volume, forehead buds
                "surface_patterns": "REFINE",   # curved aurora ribbons placement & contrast
                "materials": "REFINE",          # crystal depth, faceting & translucent shader parity
            })
            rejected = [
                f"a20c77e ({rel(rec_glb)})",
                f"c706ba4 ({rel(old_glb)})",
                f"12b39e4 ({rel(OLD_VAR / 'curlet' / 'CUR-010-aurorabloom-q1' / 'CUR-010-q1-source.glb')})",
            ]
            reg_note = "a20c77e replaced Q2's mochi sculpt, UV painted eyes, airbrushed blush, and opal lotus with purple/green spikes on a tall glossy egg."
        elif vid == "NIM-001":
            best_commit = "51408d6"
            best_blend = ROOT / "assets/creature/nimbus/recovery/nimbus-recovery-source.blend"
            best_glb = ROOT / "assets/creature/nimbus/recovery/nimbus-recovery-source.glb"
            best_prev = ROOT / "assets/creature/nimbus/recovery/previews/nimbus-recovery-reference-matched.png"
            locks.update({
                "body_geometry": "REPLACE",     # Nimbus isolated: deeper 5-lobe cloud volume needed
                "proportions": "REFINE",
                "surface_patterns": "REFINE",
            })
            rejected = [f"a20c77e ({rel(rec_glb)})"]
            reg_note = "51408d6 fixed depth (45.6 cm) & 0-coplanar mouth vs 8daa085, but Nimbus cloud lobes still need dedicated rebuild or external mesh."
        elif vid == "NIM-007":
            best_commit = "a20c77e"
            best_blend = rec_blend
            best_glb = rec_glb
            best_prev = rec_prev
            locks.update({
                "body_geometry": "REPLACE",     # follows Nimbus-specific cloud rebuild
                "native_anatomy": "REFINE",
            })
            rejected = [f"c706ba4 ({rel(old_glb)})"]
            reg_note = "a20c77e significantly improved soft pastel rainbow gradient & 3-band curved tail over c706ba4's muddy horizontal stripes."
        elif fam == "curlet":
            best_commit = "c706ba4"
            best_blend, best_glb, best_prev = old_blend, old_glb, old_prev
            locks["native_anatomy"] = "REFINE" if vid in ("CUR-004", "CUR-005", "CUR-006", "CUR-007", "CUR-008", "CUR-009") else "LOCKED"
            locks["surface_patterns"] = "REFINE" if vid in ("CUR-006", "CUR-007") else "LOCKED"
            rejected = [f"a20c77e ({rel(rec_glb)})"]
            reg_note = "a20c77e replaced Curlet's squat pear body, tiny feet, and glossy oval eyes with a taller generic SDF egg and long legs."
        elif fam == "pipkin":
            best_commit = "c706ba4"
            best_blend, best_glb, best_prev = old_blend, old_glb, old_prev
            locks["native_anatomy"] = "REFINE"
            rejected = [f"a20c77e ({rel(rec_glb)})"]
            reg_note = "a20c77e regressed rounded/floppy bunny ears into narrow pointed blades across the Pipkin family."
        elif fam == "puddlim":
            best_commit = "c706ba4"
            best_blend, best_glb, best_prev = old_blend, old_glb, old_prev
            locks["native_anatomy"] = "REFINE"
            rejected = [f"a20c77e ({rel(rec_glb)})"]
            reg_note = "a20c77e regressed capsule proportions and framed the far eye near the silhouette edge (-48 deg yaw)."
        elif fam == "cinderpuff":
            best_commit = "c706ba4"
            best_blend, best_glb, best_prev = old_blend, old_glb, old_prev
            locks["body_geometry"] = "REFINE"
            locks["native_anatomy"] = "REFINE"
            rejected = [f"a20c77e ({rel(rec_glb)})"]
            reg_note = "a20c77e stretched body height upward and thinned horns/crests into generic tubes."
        elif fam == "nimbus":
            best_commit = "c706ba4"
            best_blend, best_glb, best_prev = old_blend, old_glb, old_prev
            locks["body_geometry"] = "REPLACE"
            locks["native_anatomy"] = "REFINE"
            rejected = [f"a20c77e ({rel(rec_glb)})"]
            reg_note = "c706ba4 retains wider silhouette & clearer ears/crystals/halo than a20c77e; body awaits Nimbus-specific cloud rebuild."
        elif fam == "noctule":
            best_commit = "c706ba4"
            best_blend, best_glb, best_prev = old_blend, old_glb, old_prev
            locks["native_anatomy"] = "REFINE"
            rejected = [f"a20c77e ({rel(rec_glb)})"]
            reg_note = "a20c77e shrank corner ears and wings relative to the rounded cube body."
        else:  # grubbin
            best_commit = "c706ba4"
            best_blend, best_glb, best_prev = old_blend, old_glb, old_prev
            locks["native_anatomy"] = "REFINE"
            locks["surface_patterns"] = "REFINE" if vid == "GRU-004" else "LOCKED"
            rejected = [f"a20c77e ({rel(rec_glb)})"]
            reg_note = "a20c77e narrowed dome/crests/ears and rotated/hid the GRU-004 ammonite spiral pattern."

        # Strict disk-existence verification
        assert best_blend.exists(), f"Missing blend: {best_blend}"
        assert best_glb.exists(), f"Missing glb: {best_glb}"
        assert best_prev.exists(), f"Missing preview: {best_prev}"

        entries.append({
            "id": vid,
            "name": m["name"],
            "family": fam,
            "rarity": m["rarity"],
            "best_revision_commit": best_commit,
            "best_source_blend": rel(best_blend),
            "best_source_glb": rel(best_glb),
            "best_preview_png": rel(best_prev),
            "rejected_or_superseded_revisions": rejected,
            "component_locks": locks,
            "regression_in_a20c77e": reg_note,
            "approval_status": "provisional",
        })

    counts = {}
    for e in entries:
        counts[e["best_revision_commit"]] = counts.get(e["best_revision_commit"], 0) + 1

    out_data = {
        "schema_version": 1,
        "generated_at": "2026-12-13",
        "policy": "Best visual revision wins — newer does not mean better. Zero models modified during this inventory.",
        "total_creatures": len(entries),
        "best_revision_counts": counts,
        "creatures": entries,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out_data, indent=2), encoding="utf-8")
    print(f"WROTE {OUT} — {len(entries)} creatures, verified all paths on disk. Counts: {counts}")


if __name__ == "__main__":
    main()
