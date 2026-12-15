# CODEX TASK — CINDERPUFF FAMILY

The [Q4 freeze](../../reports/art-production/cinderpuff-q4-approval-registry.json) supersedes this original brief. All eight are human-approved.

> **Scope Lock:** Work on the **Cinderpuff** family **ONLY**. Do not modify Curlet (`CUR-001..010`), `PIP-009` (if Pipkin), or any other family.
> Target: **at least 80% human-perceived visual fidelity** to the authoritative reference.

## 1. Authoritative References

- **Collection Catalog (Authoritative):** `assets/references/mons/Cinderpuff/Cinderpuff Collection Character Catalog.png`
- **Base Body Reference:** `assets/references/mons/Pastel Apricot Monster with Coral Horns.png`
- **Golden / Base Foundation `.blend`:** `assets/creature/cinderpuff/cinderpuff-source.blend`
- **Golden / Base Foundation `.glb`:** `assets/creature/cinderpuff/cinderpuff-source.glb`
- **Reusable Standards Kit:** `assets/creature/reusable-standards/dioramates-golden-components.blend`

## 2. Family Anatomy & Workflow Rules

- **Body & Proportions:** Rounded triangular hearth-imp body with soft curved horns and flame/smoke anatomy.
- **Sockets to Preserve:** `socket_horn_l, socket_horn_r, socket_head_top, socket_face_center, socket_tail_root`
- **Expressions:** Follow each variant's exact eye/mouth expression on the reference sheet.
1. Produce the full family together, with one final human review.
2. Append Signature Eyes + `Mat_CUR-010-Q2_Eye` + `Mat_CUR-010-Q2_Ink` (and `Mat_CUR-010-Q4_Crystal` where crystalline) from `assets/creature/reusable-standards/dioramates-golden-components.blend`.
3. Keep all candidates outside live registration until explicit human approval.

## 3. Historical R2 roster (`8` Variants)

| ID | Name | Rarity | Current Status | Palette | Source `.blend` | Source `.glb` |
|---|---|---|---|---|---|---|
| `CIN-001` | Original Cinderpuff | common | **provisional** | `#F4B49A, #E98E78, #F9D6A5, #FFF0DC` | `assets/creature/variants/cinderpuff/CIN-001-original-cinderpuff-r2/CIN-001-r2-source.blend` | `assets/creature/variants/cinderpuff/CIN-001-original-cinderpuff-r2/CIN-001-r2-source.glb` |
| `CIN-002` | Toastie | common | **provisional** | `#E9C39C, #C99872, #F8E5C7, #DFA49B` | `assets/creature/variants/cinderpuff/CIN-002-toastie-r2/CIN-002-r2-source.blend` | `assets/creature/variants/cinderpuff/CIN-002-toastie-r2/CIN-002-r2-source.glb` |
| `CIN-003` | Sootkin | common | **provisional** | `#777783, #A5A3AE, #D1C8CE, #E5B4AA` | `assets/creature/variants/cinderpuff/CIN-003-sootkin-r2/CIN-003-r2-source.blend` | `assets/creature/variants/cinderpuff/CIN-003-sootkin-r2/CIN-003-r2-source.glb` |
| `CIN-004` | Magmellow | uncommon | **provisional** | `#D99D8B, #B77973, #F3C18C, #F8DEBC` | `assets/creature/variants/cinderpuff/CIN-004-magmellow-r2/CIN-004-r2-source.blend` | `assets/creature/variants/cinderpuff/CIN-004-magmellow-r2/CIN-004-r2-source.glb` |
| `CIN-005` | Sunflare | uncommon | **provisional** | `#F4D58C, #E8B56B, #FFF0C8, #E9A89D` | `assets/creature/variants/cinderpuff/CIN-005-sunflare-r2/CIN-005-r2-source.blend` | `assets/creature/variants/cinderpuff/CIN-005-sunflare-r2/CIN-005-r2-source.glb` |
| `CIN-006` | Blue Ember | rare | **provisional** | `#B5C8ED, #83BBD8, #D7CCEF, #E9F5FF` | `assets/creature/variants/cinderpuff/CIN-006-blue-ember-r2/CIN-006-r2-source.blend` | `assets/creature/variants/cinderpuff/CIN-006-blue-ember-r2/CIN-006-r2-source.glb` |
| `CIN-007` | Obsidian | epic | **provisional** | `#595563, #81788F, #C89179, #D8B9AF` | `assets/creature/variants/cinderpuff/CIN-007-obsidian-r2/CIN-007-r2-source.blend` | `assets/creature/variants/cinderpuff/CIN-007-obsidian-r2/CIN-007-r2-source.glb` |
| `CIN-008` | Solstice | legendary | **provisional** | `#FFF0D5, #EBC98C, #F6D5C1, #E5DDF2` | `assets/creature/variants/cinderpuff/CIN-008-solstice-r2/CIN-008-r2-source.blend` | `assets/creature/variants/cinderpuff/CIN-008-solstice-r2/CIN-008-r2-source.glb` |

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
