"""Generate docs/handoff/CREATURE-PRODUCTION-MASTER.md and the six self-contained
Codex family task files (PIPKIN.md, PUDDLIM.md, CINDERPUFF.md, NIMBUS.md,
NOCTULE.md, GRUBBIN.md) from verified manifests and recipes.
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HANDOFF_DIR = ROOT / "docs/handoff"
MANIFEST_60 = ROOT / "reports/art-production/runtime-60-variants-manifest.json"
GOLDEN_MANIFEST = ROOT / "assets/creature/reusable-standards/GOLDEN-STANDARDS-MANIFEST.json"

FAMILY_META = {
    "pipkin": {
        "title": "Pipkin",
        "ref_catalog": "assets/references/mons/Pipkin/Pastel Pipkin Collection Catalog.png",
        "ref_base": "assets/references/mons/Adorable Peach Bunny Chibi Toy.png",
        "pilot": "PIP-009 (Celestip) -- ALREADY APPROVED GOLDEN BASE (`11e859b`)",
        "mode": "golden_base_ready",
        "foundation_blend": "assets/creature/variants/pipkin/PIP-009-celestip-q4/PIP-009-q4-source.blend",
        "foundation_glb": "assets/creature/variants/pipkin/PIP-009-celestip-q4/PIP-009-q4-source.glb",
        "body_notes": "Inherit PIP-009 Celestip Q4's plump mochi body (`PIP-009_body`, W=0.653m, D=0.598m, H=0.492m), rounded marshmallow feet (`PIP-009_foot_l/r`), imported Curlet Signature Eyes (`CUR-010-Q2_eye_l/r`), and Pillow Gaussian airbrushed blush. Preserve PIP-009 Q4 completely untouched; refine PIP-001..PIP-008.",
        "sockets": ["socket_ear_l", "socket_ear_r", "socket_face_center", "socket_head_top", "socket_tail_root"],
        "closed_eyes": ["PIP-003 (Peachlop)", "PIP-006 (Snowdrop)", "PIP-008 (Dreamlop)"],
    },
    "puddlim": {
        "title": "Puddlim",
        "ref_catalog": "assets/references/mons/Puddlim/Puddlim Collection Creature Sheet.png",
        "ref_base": "assets/references/mons/Kawaii Aqua Blob Whale in Studio Light.png",
        "pilot": "PUD-009 (Pearlescent) -- Legendary-First Golden Base Pilot",
        "mode": "legendary_first",
        "foundation_blend": "assets/creature/puddlim/puddlim-source.blend",
        "foundation_glb": "assets/creature/puddlim/puddlim-source.glb",
        "body_notes": "Horizontal rounded aquatic capsule with compact paddle/seashell tail and side fins. Start with PUD-009 Pearlescent (sculpted seashell tail, pearl side fins, flowing curved pastel patterns, imported Signature Eyes + soft blush, aurora_opal_gem/pearl accents) and STOP for human visual approval before PUD-001..PUD-008.",
        "sockets": ["socket_head_top", "socket_face_center", "socket_tail_root", "socket_fin_l", "socket_fin_r"],
        "closed_eyes": [],
    },
    "cinderpuff": {
        "title": "Cinderpuff",
        "ref_catalog": "assets/references/mons/Cinderpuff/Cinderpuff Collection Character Catalog.png",
        "ref_base": "assets/references/mons/Pastel Apricot Monster with Coral Horns.png",
        "pilot": "CIN-008 (Solstice) -- Legendary-First Golden Base Pilot",
        "mode": "legendary_first",
        "foundation_blend": "assets/creature/cinderpuff/cinderpuff-source.blend",
        "foundation_glb": "assets/creature/cinderpuff/cinderpuff-source.glb",
        "body_notes": "Rounded triangular hearth-imp body with soft curved horns and flame/smoke anatomy. Start with CIN-008 Solstice (flowing sculpted flame crown, curved luminous tail, solar body markings, imported Signature Eyes + soft blush) and STOP for human visual approval before CIN-001..CIN-007.",
        "sockets": ["socket_horn_l", "socket_horn_r", "socket_head_top", "socket_face_center", "socket_tail_root"],
        "closed_eyes": [],
    },
    "nimbus": {
        "title": "Nimbus",
        "ref_catalog": "assets/references/mons/Nimbus/Nimbus Collection Mascot Catalog.png",
        "ref_base": "assets/references/mons/Cute Chibi Cloud with Rosy Cheeks.png",
        "pilot": "NIM-008 (Nebuloom) -- Legendary-First Golden Base Pilot (Includes Cloud-Lobe Body Recovery)",
        "mode": "legendary_first",
        "foundation_blend": "assets/creature/nimbus/nimbus-source.blend",
        "foundation_glb": "assets/creature/nimbus/nimbus-source.glb",
        "body_notes": "HIGH PRIORITY BODY RECOVERY: Nimbus requires distinct volumetric cumulus cloud lobes with crisp-yet-soft organic valleys and generous front-to-back depth (never a flat wafer or triangular blob). Start with NIM-008 Nebuloom (spiral cloud crown, integrated crystals using aurora_opal_gem, cloud tail, nebula markings, Signature Eyes + soft blush) and STOP for human approval before NIM-001..NIM-007.",
        "sockets": ["socket_head_top", "socket_face_center", "socket_tail_root"],
        "closed_eyes": [],
    },
    "noctule": {
        "title": "Noctule",
        "ref_catalog": "assets/references/mons/Noctule/Noctule Collection Creature Catalog.png",
        "ref_base": "assets/references/mons/Cute Lavender Cat Cube with Mint Wings.png",
        "pilot": "NOC-008 (Nyxora) -- Legendary-First Golden Base Pilot",
        "mode": "legendary_first",
        "foundation_blend": "assets/creature/noctule/noctule-source.blend",
        "foundation_glb": "assets/creature/noctule/noctule-source.glb",
        "body_notes": "Rounded cube body with sculpted scalloped wings and soft ears. Start with NOC-008 Nyxora (rounded butterfly-like crystalline wings with aurora_opal_gem/faceted planes, crystal horns, celestial star markings, Signature Eyes + soft blush) and STOP for human approval before NOC-001..NOC-007.",
        "sockets": ["socket_ear_l", "socket_ear_r", "socket_wing_l", "socket_wing_r", "socket_face_center", "socket_tail_root"],
        "closed_eyes": [],
    },
    "grubbin": {
        "title": "Grubbin",
        "ref_catalog": "assets/references/mons/Grubbin/Grubbin Collection Catalog Poster.png",
        "ref_base": "assets/references/mons/Cute Mochi Seal with Starry Nose.png",
        "pilot": "GRU-008 (Royal Amber) -- Legendary-First Golden Base Pilot",
        "mode": "legendary_first",
        "foundation_blend": "assets/creature/grubbin/grubbin-source.blend",
        "foundation_glb": "assets/creature/grubbin/grubbin-source.glb",
        "body_notes": "Grounded, weighted mochi dome with volumetric 3D star-shaped nose (no hovering underside). Start with GRU-008 Royal Amber (large sculpted translucent amber mineral formations using translucent_amber, organic mineral markings, Signature Eyes + soft blush) and STOP for human approval before GRU-001..GRU-007.",
        "sockets": ["socket_nose", "socket_head_top", "socket_face_center", "socket_tail_root"],
        "closed_eyes": [],
    },
}


def read_json(p: Path) -> dict:
    return json.loads(p.read_text(encoding="utf-8-sig"))


def build_master(m60: dict, golden: dict) -> str:
    rows = []
    for v in m60["variants"]:
        rows.append(
            f"| `{v['id']}` | {v['name']} | {v['family']} | {v['rarity']} | **{v['approval']}** | `{v['commit']}` | `{v['sourceBlend']}` | `{v['sourceGlb']}` | `{v['runtimeGlb']}` |"
        )
    table_md = "\n".join(
        [
            "| ID | Name | Family | Rarity | Status | Commit/Rev | Source `.blend` | Source `.glb` | Runtime `.glb` |",
            "|---|---|---|---|---|---|---|---|---|",
            *rows,
        ]
    )

    return f"""# DIORAMATES — CREATURE PRODUCTION MASTER (CODEX HANDOFF)

This document is the single authoritative handoff for independent **Codex** production sessions expanding the remaining 49 provisional creature variants across the 6 non-Curlet families (`Pipkin`, `Puddlim`, `Cinderpuff`, `Nimbus`, `Noctule`, `Grubbin`).

## 1. Current Production State (Verified)

- **Total Native Variants Registered & Playable in Runtime:** `60` (`10` Curlet, `9` Pipkin, `9` Puddlim, `8` Cinderpuff, `8` Nimbus, `8` Noctule, `8` Grubbin)
- **Human Visually Approved & Frozen (`11`):**
  - **All 10 Curlet Q4 variants (`CUR-001`..`CUR-010`)** — frozen at `37e1618` ([`OMP-CURLET-Q4-HANDOFF-MANIFEST.md`](../../assets/creature/OMP-CURLET-Q4-HANDOFF-MANIFEST.md), [`curlet-q4-approval-registry.json`](../../reports/art-production/curlet-q4-approval-registry.json)).
  - **`PIP-009` Celestip Q4 (Final Shape Polish)** — frozen at `11e859b` ([`pipkin-q4-approval-registry.json`](../../reports/art-production/pipkin-q4-approval-registry.json)). Approved **Pipkin Golden Base**.
- **Provisional Runtime Assets (`49`):** `PIP-001..008`, `PUD-001..009`, `CIN-001..008`, `NIM-001..008`, `NOC-001..008`, `GRU-001..008` are staged from R2 sources for runtime testing and marked `"approval": "provisional"`.

---

## 2. Authoritative Reference Directories

| Family | Collection Catalog (Authoritative) | Base Form Reference |
|---|---|---|
| Curlet | `assets/references/mons/Curlet/Curlet Botanical Collection Catalog.png` | `assets/creature/curlet-hero.glb` (All 10 Q4 approved) |
| Pipkin | `assets/references/mons/Pipkin/Pastel Pipkin Collection Catalog.png` | `assets/references/mons/Adorable Peach Bunny Chibi Toy.png` |
| Puddlim | `assets/references/mons/Puddlim/Puddlim Collection Creature Sheet.png` | `assets/references/mons/Kawaii Aqua Blob Whale in Studio Light.png` |
| Cinderpuff | `assets/references/mons/Cinderpuff/Cinderpuff Collection Character Catalog.png` | `assets/references/mons/Pastel Apricot Monster with Coral Horns.png` |
| Nimbus | `assets/references/mons/Nimbus/Nimbus Collection Mascot Catalog.png` | `assets/references/mons/Cute Chibi Cloud with Rosy Cheeks.png` |
| Noctule | `assets/references/mons/Noctule/Noctule Collection Creature Catalog.png` | `assets/references/mons/Cute Lavender Cat Cube with Mint Wings.png` |
| Grubbin | `assets/references/mons/Grubbin/Grubbin Collection Catalog Poster.png` | `assets/references/mons/Cute Mochi Seal with Starry Nose.png` |

---

## 3. Complete 60-Creature Asset Inventory

{table_md}

---

## 4. Frozen Golden Standards & Reusable Component Kit

Never approximate or recreate approved components. Load them directly from:
- **Golden Components `.blend`:** `{golden['goldenComponentsBlend']}` (`sha256: {golden['goldenComponentsBlendSha256'][:16]}...`)
- **Manifest:** `assets/creature/reusable-standards/GOLDEN-STANDARDS-MANIFEST.json`
- **Curlet Family Foundation:** `CUR-001` Q4 (`e5fa897`) — `{golden['foundations']['curlet']['sourceBlend']}`
- **Curlet Legendary & Crystal Standard:** `CUR-010` Q4 (`ce2d01e`) — `{golden['foundations']['curletLegendaryCrystal']['sourceBlend']}`
- **Pipkin Family Foundation:** `PIP-009` Q4 (`11e859b`) — `{golden['foundations']['pipkin']['sourceBlend']}`

### Signature Eye Inheritance Procedure
1. Append `CUR-010-Q2_eye_l`, `CUR-010-Q2_eye_r`, `Mat_CUR-010-Q2_Eye`, and `Mat_CUR-010-Q2_Ink` via `bpy.data.libraries.load(..., link=False)` from `assets/creature/reusable-standards/dioramates-golden-components.blend`.
2. Copy `assets/creature/reusable-standards/T_SignatureEye_Standard.png` (byte-identical SHA-256 copy of `T_Curlet_CUR-010-Q4_Eye.png`) and bind to `Mat_CUR-010-Q2_Eye` (`sRGB`, `Roughness: 0.08`, `Coat Weight: 0.92`, `Coat Roughness: 0.04`).
3. Adapt ONLY uniform scale and rigid centroid placement via `body_obj.ray_cast` so the eyes embed cleanly (`~1.2 cm`) with zero floating gap or edge clipping.
4. Preserve authored closed/squinting eye expressions where the reference depicts them (e.g. `PIP-003`, `PIP-006`, `PIP-008`).

### UV-Painted Soft Blush & Surface Mask Technique
- Reference implementations: `tools/assets/gen_cur001_q4_textures.py` and `tools/assets/gen_pip009_q4_textures.py`.
- Export a 2048×2048 UV→3D position lookup (`.npz`) from the body mesh, paint base gradients, flank markings, and belly patches in NumPy/Pillow, then draw cheek ellipses into an `L` mask, apply `ImageFilter.GaussianBlur(radius=26)` (at 2048 px) + `opacity ~0.82`, and composite with `Image.composite(...)`. Never use hard-edged protruding cheek meshes.

### Candidate C Aurora Opal Gemstone Material (`aurora_opal_gem`)
- Defined in `assets/creature/materials/a02-material-library.json` (`presets.aurora_opal_gem`):
  - **Blender Cycles (`Mat_CUR-010-Q4_Crystal`):** `Transmission Weight: 0.90`, `Roughness: 0.055`, `IOR: 1.49`, `Coat Weight: 1.0`, `Coat Roughness: 0.018`, `Coat IOR: 1.58`, `Thin Film Thickness: 500.0`, `Thin Film IOR: 1.48`, `Dispersion Scale: 0.20`, `Abbe Number: 42.0`, `Volume Absorption Density: 0.65` (`[0.88, 0.91, 1.0]`). Vertex color attribute MUST be named `"Color"`.
  - **Three.js r187 (`MeshPhysicalMaterial` in `src/render/variantRig.ts`):** `roughness: 0.055`, `ior: 1.49`, `transmission: 0.88`, `thickness: 0.21`, `attenuationColor: "#b8c4ff"`, `attenuationDistance: 0.22`, `dispersion: 0.28`, `clearcoat: 1.0`, `clearcoatRoughness: 0.018`, `iridescence: 1.0`, `iridescenceIOR: 1.48`, `iridescenceThicknessRange: [260, 540]`, `envMapIntensity: 1.62`.

---

## 5. Required Skills & Working Commands

- **Installed Skills (`.agents/skills/` & `.claude/skills/`):**
  - `blender-core`, `stylized-designer-toy-art`, `blender-texture-masks`, `blender-pbr-materials`, `blender-organic-curves`, `blender-hardsurface-modeling`, `blender-asset-qa`, `threejs-materials`.
  - Verify skill integrity: `npm run skills:verify`
- **Blender & QA Commands:**
  - Run script in Blender 5.3: `python .agents/skills/blender-core/scripts/run_in_blender.py <script.py>`
  - Asset QA gate: `python .agents/skills/blender-core/scripts/run_in_blender.py --blend <file.blend> .agents/skills/blender-asset-qa/scripts/qa_check.py -- --profile game`
  - Khronos validator: `node -e "import('gltf-validator').then(async ({{validateBytes}}) => ...)"`
  - Three.js parity preview: `node tools/assets/render_pip009_q4_threejs.mjs` (adapt GLB path per variant)
  - Stage updated GLBs into runtime: `python tools/assets/stage_60_runtime_variants.py`

---

## 6. Runtime Integration Architecture

- `content/creatures/families.json` → `families.<species>.variants.<ID>` (`NativeVariantDef` validated by `src/core/schema.ts` & `src/core/validate.ts`).
- `content/economy.json` → `meadow_egg` & `gilded_egg` pool all 7 body families (`curlet`, `pipkin`, `puddlim`, `cinderpuff`, `nimbus`, `noctule`, `grubbin`).
- `src/render/variantRig.ts` → `NativeVariantRig` loads `/<variant.glb>`, upgrades crystal/amber materials (`aurora_opal_gem`, `translucent_frost_crystal`, `translucent_amber`), grounds `min.y = 0`, enforces `<= 1.0 m` metric scale, and drives animation poses.
- `src/render/creatureFactory.ts` & `src/world/world.ts` → routes native variants to `NativeVariantRig` while keeping `CurletRig` (`peach` etc.) and Style Capsule skins intact.
- `src/world/player.ts` → `hatch()`, `buy('color:<id>')`, and `view().collection` (60 slots across all 7 families, preserving v1/v2/v3 saves).

---

## 7. Known Technical & Visual Limitations

- `PIP-001..008`, `PUD-001..009`, `CIN-001..008`, `NIM-001..008`, `NOC-001..008`, and `GRU-001..008` currently run with provisional R2 geometry/textures and require Q4 visual recovery (target `>= 80%` human-perceived fidelity).
- `CUR-001` (`14,596` tris), `CUR-002` (`18,152` tris), `CUR-004` (`15,424` tris), `CUR-005` (`15,844` tris), `CUR-008` (`22,640` tris), and `CUR-009` (`15,524` tris) exceed the `14,000`-tri runtime budget at source level; LOD decimation is a separate runtime optimization pass that must never overwrite frozen sources.
- Pre-existing `tests/hybridPhysics.test.ts` failure (`hybrid_tree_v1` distance check) is unrelated to creature production.

---

## 8. Visual Acceptance & Non-Regression Rules

1. Every Codex task works on **one assigned family only** (`PIPKIN.md`, `PUDDLIM.md`, etc.).
2. **Legendary-first Golden Base rule:** For `Puddlim`, `Cinderpuff`, `Nimbus`, `Noctule`, and `Grubbin`, build and polish ONLY the Legendary variant first and **stop for human visual approval** before touching Common–Epic variants.
3. For `Pipkin`, inherit the already-approved `PIP-009` Celestip Q4 Golden Base and never modify `PIP-009`.
4. Deliver reference-matched Cycles + Three.js comparisons, `qa_check.py` (`0` errors), Khronos (`0` err / `0` warn), and lock verification JSON before requesting human review.
"""


def build_family_doc(fam: str, variants: list[dict]) -> str:
    meta = FAMILY_META[fam]
    v_rows = []
    for v in variants:
        rec = read_json(ROOT / f"assets/creature/appearance-recipes/{fam}/{v['id']}.json")
        pal = ", ".join(rec.get("palette", []))
        v_rows.append(
            f"| `{v['id']}` | {v['name']} | {v['rarity']} | **{v['approval']}** | `{pal}` | `{v['sourceBlend']}` | `{v['sourceGlb']}` |"
        )
    table_md = "\n".join(
        [
            "| ID | Name | Rarity | Current Status | Palette | Source `.blend` | Source `.glb` |",
            "|---|---|---|---|---|---|---|",
            *v_rows,
        ]
    )
    closed_note = (
        f"- **Preserve Closed-Eye Expressions On:** {', '.join(meta['closed_eyes'])}\n"
        if meta["closed_eyes"]
        else "- **Expressions:** Follow each variant's exact eye/mouth expression on the reference sheet.\n"
    )
    workflow_rule = (
        f"1. **Golden Base Ready:** `PIP-009` Celestip Q4 is already human-approved (`11e859b`). Do **NOT** modify `PIP-009`.\n"
        f"2. Inherit `PIP-009_body`, `PIP-009_foot_l/r`, `CUR-010-Q2_eye_l/r`, `Mat_CUR-010-Q2_Eye`, `Mat_CUR-010-Q2_Ink`, and Pillow Gaussian blush from `{meta['foundation_blend']}` to refine `PIP-001`..`PIP-008` in small batches."
        if meta["mode"] == "golden_base_ready"
        else f"1. **Legendary-First Pilot:** Start **ONLY** with `{meta['pilot']}`.\n"
        f"2. Append Signature Eyes + `Mat_CUR-010-Q2_Eye` + `Mat_CUR-010-Q2_Ink` (and `Mat_CUR-010-Q4_Crystal` where crystalline) from `assets/creature/reusable-standards/dioramates-golden-components.blend`.\n"
        f"3. **STOP for human visual approval** of the Legendary Golden Base before refining any other variants in this family."
    )

    return f"""# CODEX TASK — {meta['title'].upper()} FAMILY

> **Scope Lock:** Work on the **{meta['title']}** family **ONLY**. Do not modify Curlet (`CUR-001..010`), `PIP-009` (if Pipkin), or any other family.
> Target: **at least 80% human-perceived visual fidelity** to the authoritative reference.

## 1. Authoritative References

- **Collection Catalog (Authoritative):** `{meta['ref_catalog']}`
- **Base Body Reference:** `{meta['ref_base']}`
- **Golden / Base Foundation `.blend`:** `{meta['foundation_blend']}`
- **Golden / Base Foundation `.glb`:** `{meta['foundation_glb']}`
- **Reusable Standards Kit:** `assets/creature/reusable-standards/dioramates-golden-components.blend`

## 2. Family Anatomy & Workflow Rules

- **Body & Proportions:** {meta['body_notes']}
- **Sockets to Preserve:** `{', '.join(meta['sockets'])}`
{closed_note}{workflow_rule}

## 3. Variant Roster (`{len(variants)}` Variants)

{table_md}

## 4. Required Skills & Verification Commands

- Load & apply: `blender-core`, `stylized-designer-toy-art`, `blender-texture-masks`, `blender-pbr-materials`, `blender-asset-qa`, `threejs-materials` (+ `blender-organic-curves` / `blender-hardsurface-modeling` as needed).
- Run Blender headless:
  ```powershell
  python .agents/skills/blender-core/scripts/run_in_blender.py <script.py>
  ```
- Run Asset QA (`0` errors, `0` z-fighting, `0` floating, `ground_z = 0.0`):
  ```powershell
  python .agents/skills/blender-core/scripts/run_in_blender.py --blend <out.blend> .agents/skills/blender-asset-qa/scripts/qa_check.py -- --profile game
  ```
- Run Khronos `gltf-validator` (`0` errors, `0` warnings) and verify `npm run skills:verify` passes.
- Render reference-matched Cycles 3/4 + front + close-ups + Three.js WebGL2 parity comparison before stopping for human visual review.
"""


def main() -> None:
    HANDOFF_DIR.mkdir(parents=True, exist_ok=True)
    m60 = read_json(MANIFEST_60)
    golden = read_json(GOLDEN_MANIFEST)

    (HANDOFF_DIR / "CREATURE-PRODUCTION-MASTER.md").write_text(build_master(m60, golden), encoding="utf-8")
    for fam in ("pipkin", "puddlim", "cinderpuff", "nimbus", "noctule", "grubbin"):
        fam_vars = [v for v in m60["variants"] if v["family"] == fam]
        fname = f"{fam.upper()}.md"
        (HANDOFF_DIR / fname).write_text(build_family_doc(fam, fam_vars), encoding="utf-8")
        print(f"Wrote docs/handoff/{fname} ({len(fam_vars)} variants)")
    print("Wrote docs/handoff/CREATURE-PRODUCTION-MASTER.md")


if __name__ == "__main__":
    main()
