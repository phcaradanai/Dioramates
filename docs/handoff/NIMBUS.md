# CODEX TASK — NIMBUS FAMILY

> **Scope Lock:** Work on the **Nimbus** family **ONLY**. Do not modify Curlet (`CUR-001..010`), `PIP-009` (if Pipkin), or any other family.
> Target: **at least 80% human-perceived visual fidelity** to the authoritative reference.

[Nimbus Q4 review and production handoff](../../reports/art-production/nimbus-q4/collection/README.md) · All eight R01 variants are human-approved and frozen at 9638e0b. The R2 paths below remain for existing saves.

## 1. Authoritative References

- **Collection Catalog (Authoritative):** `assets/references/mons/Nimbus/Nimbus Collection Mascot Catalog.png`
- **Base Body Reference:** `assets/references/mons/Cute Chibi Cloud with Rosy Cheeks.png`
- **Golden / Base Foundation `.blend`:** `assets/creature/nimbus/nimbus-source.blend`
- **Golden / Base Foundation `.glb`:** `assets/creature/nimbus/nimbus-source.glb`
- **Reusable Standards Kit:** `assets/creature/reusable-standards/dioramates-golden-components.blend`

## 2. Family Anatomy & Workflow Rules

- **Body & Proportions:** HIGH PRIORITY BODY RECOVERY: Nimbus requires distinct volumetric cumulus cloud lobes with crisp-yet-soft organic valleys and generous front-to-back depth (never a flat wafer or triangular blob).
- **Sockets to Preserve:** `socket_head_top, socket_face_center, socket_tail_root`
- **Expressions:** Follow each variant's exact eye/mouth expression on the reference sheet.
1. Produce the full family together, with one final human review.
2. Append Signature Eyes + `Mat_CUR-010-Q2_Eye` + `Mat_CUR-010-Q2_Ink` (and `Mat_CUR-010-Q4_Crystal` where crystalline) from `assets/creature/reusable-standards/dioramates-golden-components.blend`.
   The kit lacks the crystal material. Load it directly from the frozen CUR-010 Q4 source.
3. Keep all candidates outside live registration until explicit human approval.

## 3. Variant Roster (`8` Variants)

| ID | Name | Rarity | Current Status | Palette | Source `.blend` | Source `.glb` |
|---|---|---|---|---|---|---|
| `NIM-001` | Original Nimbus | common | **provisional** | `#F5F7FA, #D6EAF5, #A6CBE7, #EFB9C8` | `assets/creature/variants/nimbus/NIM-001-original-nimbus-r2/NIM-001-r2-source.blend` | `assets/creature/variants/nimbus/NIM-001-original-nimbus-r2/NIM-001-r2-source.glb` |
| `NIM-002` | Drizzle | common | **provisional** | `#C2D9ED, #91B4D4, #E1EEF7, #D8B5C8` | `assets/creature/variants/nimbus/NIM-002-drizzle-r2/NIM-002-r2-source.blend` | `assets/creature/variants/nimbus/NIM-002-drizzle-r2/NIM-002-r2-source.glb` |
| `NIM-003` | Peachsky | common | **provisional** | `#F4D1BB, #EAB4AC, #F9E5D1, #DDA2AE` | `assets/creature/variants/nimbus/NIM-003-peachsky-r2/NIM-003-r2-source.blend` | `assets/creature/variants/nimbus/NIM-003-peachsky-r2/NIM-003-r2-source.glb` |
| `NIM-004` | Breezy | uncommon | **provisional** | `#C4E3DA, #B3D7CA, #EAF3E9, #D5E4EF` | `assets/creature/variants/nimbus/NIM-004-breezy-r2/NIM-004-r2-source.blend` | `assets/creature/variants/nimbus/NIM-004-breezy-r2/NIM-004-r2-source.glb` |
| `NIM-005` | Thunderbun | uncommon | **provisional** | `#9290A9, #B7B5CB, #EAD69B, #DDB0C0` | `assets/creature/variants/nimbus/NIM-005-thunderbun-r2/NIM-005-r2-source.blend` | `assets/creature/variants/nimbus/NIM-005-thunderbun-r2/NIM-005-r2-source.glb` |
| `NIM-006` | Haloft | rare | **provisional** | `#F8EEDB, #E7CEA0, #FFF8EC, #E9C3B5` | `assets/creature/variants/nimbus/NIM-006-haloft-r2/NIM-006-r2-source.blend` | `assets/creature/variants/nimbus/NIM-006-haloft-r2/NIM-006-r2-source.glb` |
| `NIM-007` | Rainbowisp | epic | **provisional** | `#E9BCD4, #F5DDA5, #B9DED0, #C6C1E9` | `assets/creature/variants/nimbus/NIM-007-rainbowisp-r2/NIM-007-r2-source.blend` | `assets/creature/variants/nimbus/NIM-007-rainbowisp-r2/NIM-007-r2-source.glb` |
| `NIM-008` | Nebuloom | legendary | **provisional** | `#C8C8E8, #DFC4E8, #AEDBD9, #F4E7D6` | `assets/creature/variants/nimbus/NIM-008-nebuloom-r2/NIM-008-r2-source.blend` | `assets/creature/variants/nimbus/NIM-008-nebuloom-r2/NIM-008-r2-source.glb` |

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
