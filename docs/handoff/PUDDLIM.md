# CODEX TASK — PUDDLIM FAMILY

> **Scope Lock:** Work on the **Puddlim** family **ONLY**. Do not modify Curlet (`CUR-001..010`), `PIP-009` (if Pipkin), or any other family.
> Target: **at least 80% human-perceived visual fidelity** to the authoritative reference.

## 1. Authoritative References

- **Collection Catalog (Authoritative):** `assets/references/mons/Puddlim/Puddlim Collection Creature Sheet.png`
- **Base Body Reference:** `assets/references/mons/Kawaii Aqua Blob Whale in Studio Light.png`
- **Golden / Base Foundation `.blend`:** `assets/creature/puddlim/puddlim-source.blend`
- **Golden / Base Foundation `.glb`:** `assets/creature/puddlim/puddlim-source.glb`
- **Golden Base Specification (Frozen PUD-009 R03):** `docs/handoff/PUDDLIM-GOLDEN-BASE-Q4.md`
- **Complete Q4 Collection Review:** `reports/art-production/puddlim-q4-candidates/PUDDLIM-Q4-COLLECTION-REVIEW.md`
- **Reusable Standards Kit:** `assets/creature/reusable-standards/dioramates-golden-components.blend`

## 2. Family Anatomy & Workflow Rules

- **Body & Proportions:** Horizontal rounded aquatic capsule with compact paddle/seashell tail and side fins. Start with PUD-009 Pearlescent (sculpted seashell tail, pearl side fins, flowing curved pastel patterns, imported Signature Eyes + soft blush, aurora_opal_gem/pearl accents) and STOP for human visual approval before PUD-001..PUD-008.
- **Sockets to Preserve:** `socket_head_top, socket_face_center, socket_tail_root, socket_fin_l, socket_fin_r`
- **Expressions:** Follow each variant's exact eye/mouth expression on the reference sheet.
1. **Legendary-First Pilot:** Start **ONLY** with `PUD-009 (Pearlescent) -- Legendary-First Golden Base Pilot`.
2. Append Signature Eyes + `Mat_CUR-010-Q2_Eye` + `Mat_CUR-010-Q2_Ink` (and `Mat_CUR-010-Q4_Crystal` where crystalline) from `assets/creature/reusable-standards/dioramates-golden-components.blend`.
3. **STOP for human visual approval** of the Legendary Golden Base before refining any other variants in this family.

## 3. Variant Roster (`9` Variants)

| ID | Name | Rarity | Current Status | Palette | Source `.blend` | Source `.glb` |
|---|---|---|---|---|---|---|
| `PUD-001` | Original Puddlim | common | **Q4 — HUMAN APPROVED (R01 @ `4204ea3`)** | `#B5DFE6, #E1F3F1, #83BBCB, #ECA9B4` | `assets/creature/variants/puddlim/PUD-001-original-puddlim-q4/PUD-001-q4-source.blend` | `assets/creature/variants/puddlim/PUD-001-original-puddlim-q4/PUD-001-q4-source.glb` |
| `PUD-002` | Pebble | common | **Q4 — HUMAN APPROVED (R01 @ `4204ea3`)** | `#D5D0C7, #B5B9BD, #F0E5D5, #DDAE9F` | `assets/creature/variants/puddlim/PUD-002-pebble-q4/PUD-002-q4-source.blend` | `assets/creature/variants/puddlim/PUD-002-pebble-q4/PUD-002-q4-source.glb` |
| `PUD-003` | Lilypad | common | **Q4 — HUMAN APPROVED (R01 @ `4204ea3`)** | `#BCD8AE, #87B59A, #E5F0D6, #E8B6BA` | `assets/creature/variants/puddlim/PUD-003-lilypad-q4/PUD-003-q4-source.blend` | `assets/creature/variants/puddlim/PUD-003-lilypad-q4/PUD-003-q4-source.glb` |
| `PUD-004` | Axolumi | uncommon | **Q4 — HUMAN APPROVED (R01 @ `4204ea3`)** | `#F1C9D5, #D99EB5, #FFF0E9, #C9B7E5` | `assets/creature/variants/puddlim/PUD-004-axolumi-q4/PUD-004-q4-source.blend` | `assets/creature/variants/puddlim/PUD-004-axolumi-q4/PUD-004-q4-source.glb` |
| `PUD-005` | Blue Lagoon | uncommon | **Q4 — HUMAN APPROVED (R01 @ `4204ea3`)** | `#90D5D2, #65B6C3, #DDF3ED, #F2B0A8` | `assets/creature/variants/puddlim/PUD-005-blue-lagoon-q4/PUD-005-q4-source.blend` | `assets/creature/variants/puddlim/PUD-005-blue-lagoon-q4/PUD-005-q4-source.glb` |
| `PUD-006` | Coralfin | rare | **Q4 — HUMAN APPROVED (R01 @ `4204ea3`)** | `#F1BEAD, #DB9089, #FFF0DB, #B7D9CF` | `assets/creature/variants/puddlim/PUD-006-coralfin-q4/PUD-006-q4-source.blend` | `assets/creature/variants/puddlim/PUD-006-coralfin-q4/PUD-006-q4-source.glb` |
| `PUD-007` | Jellydrop | rare | **Q4 — HUMAN APPROVED (R02 @ `810f1b6`)** | `#BDC1EE, #9FA5E2, #D7CEEF, #7CD5FA` | `assets/creature/variants/puddlim/PUD-007-jellydrop-q4/PUD-007-q4-source.blend` | `assets/creature/variants/puddlim/PUD-007-jellydrop-q4/PUD-007-q4-source.glb` |
| `PUD-008` | Tidehorn | epic | **Q4 — HUMAN APPROVED (R01 @ `4204ea3`)** | `#A4D3CB, #6CA9AB, #F2E8D2, #BDC9E5` | `assets/creature/variants/puddlim/PUD-008-tidehorn-q4/PUD-008-q4-source.blend` | `assets/creature/variants/puddlim/PUD-008-tidehorn-q4/PUD-008-q4-source.glb` |
| `PUD-009` | Pearlescent | legendary | **Q4 — HUMAN APPROVED (Frozen Golden Base @ `b238c49`)** | `#E7EEF2, #B6DED8, #D7C8EB, #F5E7CD` | `assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.blend` | `assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.glb` |

> **Full Family Q4 Approval Status (`PUDDLIM` Complete — 9/9 Approved):** Human visual approval is recorded for all nine native Puddlim variants in `reports/art-production/puddlim-q4-approval-registry.json` (`PUD-001..006/008` R01 @ `4204ea3`, `PUD-007` R02 @ `810f1b6`, `PUD-009` R03 Golden Base @ `b238c49`). All 45 source `.blend`/`.glb`/texture/runtime `.glb` hashes are frozen. Visual refinement is stopped; all 9 runtime GLBs are staged into `public/assets/creature/variants/puddlim/` and integrated into `content/creatures/families.json`, Studio Collection Library, Creature Egg, and `src/render/variantRig.ts`.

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
