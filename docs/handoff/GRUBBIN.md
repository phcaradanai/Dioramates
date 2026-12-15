# CODEX TASK — GRUBBIN FAMILY

> **Scope Lock:** Work on the **Grubbin** family **ONLY**. Do not modify Curlet (`CUR-001..010`), `PIP-009` (if Pipkin), or any other family.
> Target: **at least 80% human-perceived visual fidelity** to the authoritative reference.

## 1. Authoritative References

- **Collection Catalog (Authoritative):** `assets/references/mons/Grubbin/Grubbin Collection Catalog Poster.png`
- **Base Body Reference:** `assets/references/mons/Cute Mochi Seal with Starry Nose.png`
- **Golden / Base Foundation `.blend`:** `assets/creature/grubbin/grubbin-source.blend`
- **Golden / Base Foundation `.glb`:** `assets/creature/grubbin/grubbin-source.glb`
- **Reusable Standards Kit:** `assets/creature/reusable-standards/dioramates-golden-components.blend`

## 2. Family Anatomy & Workflow Rules

- **Body & Proportions:** Grounded, weighted mochi dome with volumetric 3D star-shaped nose (no hovering underside).
- **Sockets to Preserve:** `socket_nose, socket_head_top, socket_face_center, socket_tail_root`
- **Expressions:** Follow each variant's exact eye/mouth expression on the reference sheet.
1. Produce the full family together, with one final human review.
2. Append Signature Eyes + `Mat_CUR-010-Q2_Eye` + `Mat_CUR-010-Q2_Ink` (and `Mat_CUR-010-Q4_Crystal` where crystalline) from `assets/creature/reusable-standards/dioramates-golden-components.blend`.
3. Keep all candidates outside live registration until explicit human approval.

## 3. Variant Roster (`8` Variants)

| ID | Name | Rarity | Current Status | Palette | Source `.blend` | Source `.glb` |
|---|---|---|---|---|---|---|
| `GRU-001` | Original Grubbin | common | **provisional** | `#E5CFB5, #F1B9BD, #F3E5D3, #D2B49C` | `assets/creature/variants/grubbin/GRU-001-original-grubbin-r2/GRU-001-r2-source.blend` | `assets/creature/variants/grubbin/GRU-001-original-grubbin-r2/GRU-001-r2-source.glb` |
| `GRU-002` | Mudmunch | common | **provisional** | `#C3A086, #A98270, #EAD8C0, #DCA6A5` | `assets/creature/variants/grubbin/GRU-002-mudmunch-r2/GRU-002-r2-source.blend` | `assets/creature/variants/grubbin/GRU-002-mudmunch-r2/GRU-002-r2-source.glb` |
| `GRU-003` | Truffle | common | **provisional** | `#DCC5AE, #B89780, #F4E7D5, #E7B2AA` | `assets/creature/variants/grubbin/GRU-003-truffle-r2/GRU-003-r2-source.blend` | `assets/creature/variants/grubbin/GRU-003-truffle-r2/GRU-003-r2-source.glb` |
| `GRU-004` | Fossilump | uncommon | **provisional** | `#E6C7A4, #BF9278, #F3E5CF, #D7A8A0` | `assets/creature/variants/grubbin/GRU-004-fossilump-r2/GRU-004-r2-source.blend` | `assets/creature/variants/grubbin/GRU-004-fossilump-r2/GRU-004-r2-source.glb` |
| `GRU-005` | Geodekin | uncommon | **provisional** | `#B9B1C9, #968BAD, #C9D8E9, #E6D7F3` | `assets/creature/variants/grubbin/GRU-005-geodekin-r2/GRU-005-r2-source.blend` | `assets/creature/variants/grubbin/GRU-005-geodekin-r2/GRU-005-r2-source.glb` |
| `GRU-006` | Terracotta | rare | **provisional** | `#CF9680, #E7B79B, #F2E2CC, #A8B6A0` | `assets/creature/variants/grubbin/GRU-006-terracotta-r2/GRU-006-r2-source.blend` | `assets/creature/variants/grubbin/GRU-006-terracotta-r2/GRU-006-r2-source.glb` |
| `GRU-007` | Jadeling | epic | **provisional** | `#86B9A4, #B5D7BF, #609C89, #F0E4C9` | `assets/creature/variants/grubbin/GRU-007-jadeling-r2/GRU-007-r2-source.blend` | `assets/creature/variants/grubbin/GRU-007-jadeling-r2/GRU-007-r2-source.glb` |
| `GRU-008` | Royal Amber | legendary | **provisional** | `#D9A253, #F1CD87, #B77D42, #F7E6C6` | `assets/creature/variants/grubbin/GRU-008-royal-amber-r2/GRU-008-r2-source.blend` | `assets/creature/variants/grubbin/GRU-008-royal-amber-r2/GRU-008-r2-source.glb` |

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
