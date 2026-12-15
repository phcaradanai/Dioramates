# CODEX TASK — NOCTULE FAMILY

All eight Noctule Q4 R01 models are frozen following human approval at `ef2b530`. The [approval registry](../../reports/art-production/noctule-q4-approval-registry.json) binds the source and runtime hashes and records Final Polish items. The table below retains the historical R2 inputs.

**NOCTULE Q4 — PENDING FINAL COLLECTION HUMAN APPROVAL**

[Eight R01 comparisons, runtime validation and rebuild instructions](../../reports/art-production/noctule-q4/collection/README.md). The existing live files remain unchanged.

> **Scope Lock:** Work on the **Noctule** family **ONLY**. Do not modify Curlet (`CUR-001..010`), `PIP-009` (if Pipkin), or any other family.
> Target: **at least 80% human-perceived visual fidelity** to the authoritative reference.

## 1. Authoritative References

- **Collection Catalog (Authoritative):** `assets/references/mons/Noctule/Noctule Collection Creature Catalog.png`
- **Base Body Reference:** `assets/references/mons/Cute Lavender Cat Cube with Mint Wings.png`
- **Golden / Base Foundation `.blend`:** `assets/creature/noctule/noctule-source.blend`
- **Golden / Base Foundation `.glb`:** `assets/creature/noctule/noctule-source.glb`
- **Reusable Standards Kit:** `assets/creature/reusable-standards/dioramates-golden-components.blend`

## 2. Family Anatomy & Workflow Rules

- **Body & Proportions:** Rounded cube body with sculpted scalloped wings and soft ears.
- **Sockets to Preserve:** `socket_ear_l, socket_ear_r, socket_wing_l, socket_wing_r, socket_face_center, socket_tail_root`
- **Expressions:** Follow each variant's exact eye/mouth expression on the reference sheet.
1. Produce the full family together, with one final human review.
2. Append Signature Eyes + `Mat_CUR-010-Q2_Eye` + `Mat_CUR-010-Q2_Ink` (and `Mat_CUR-010-Q4_Crystal` where crystalline) from `assets/creature/reusable-standards/dioramates-golden-components.blend`.
3. Keep all candidates outside live registration until explicit human approval.

## 3. Variant Roster (`8` Variants)

| ID | Name | Rarity | Current Status | Palette | Source `.blend` | Source `.glb` |
|---|---|---|---|---|---|---|
| `NOC-001` | Original Noctule | common | **provisional** | `#C8BCE8, #82C4C0, #A99BD4, #EDB5C9` | `assets/creature/variants/noctule/NOC-001-original-noctule-r2/NOC-001-r2-source.blend` | `assets/creature/variants/noctule/NOC-001-original-noctule-r2/NOC-001-r2-source.glb` |
| `NOC-002` | Duskie | common | **provisional** | `#E5B8C8, #C5ADD8, #F3D7C7, #BA8FAB` | `assets/creature/variants/noctule/NOC-002-duskie-r2/NOC-002-r2-source.blend` | `assets/creature/variants/noctule/NOC-002-duskie-r2/NOC-002-r2-source.glb` |
| `NOC-003` | Mochibat | common | **provisional** | `#F0DDC6, #BFA18D, #D8B8A4, #E9B5AC` | `assets/creature/variants/noctule/NOC-003-mochibat-r2/NOC-003-r2-source.blend` | `assets/creature/variants/noctule/NOC-003-mochibat-r2/NOC-003-r2-source.glb` |
| `NOC-004` | Mothkin | uncommon | **provisional** | `#C5D4B6, #F0E5CB, #C8A47C, #E8A8AB` | `assets/creature/variants/noctule/NOC-004-mothkin-r2/NOC-004-r2-source.blend` | `assets/creature/variants/noctule/NOC-004-mothkin-r2/NOC-004-r2-source.glb` |
| `NOC-005` | Vampuff | uncommon | **provisional** | `#947EAD, #B9829C, #694F82, #E4B1BA` | `assets/creature/variants/noctule/NOC-005-vampuff-r2/NOC-005-r2-source.blend` | `assets/creature/variants/noctule/NOC-005-vampuff-r2/NOC-005-r2-source.glb` |
| `NOC-006` | Echowing | rare | **provisional** | `#AFC3E8, #8FCBCB, #789BBF, #DAD5F1` | `assets/creature/variants/noctule/NOC-006-echowing-r2/NOC-006-r2-source.blend` | `assets/creature/variants/noctule/NOC-006-echowing-r2/NOC-006-r2-source.glb` |
| `NOC-007` | Eclipse | epic | **provisional** | `#555875, #8384AC, #D5B486, #C7B9DD` | `assets/creature/variants/noctule/NOC-007-eclipse-r2/NOC-007-r2-source.blend` | `assets/creature/variants/noctule/NOC-007-eclipse-r2/NOC-007-r2-source.glb` |
| `NOC-008` | Nyxora | legendary | **provisional** | `#464561, #7772A2, #65A5AD, #D9C4E6` | `assets/creature/variants/noctule/NOC-008-nyxora-r2/NOC-008-r2-source.blend` | `assets/creature/variants/noctule/NOC-008-nyxora-r2/NOC-008-r2-source.glb` |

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
