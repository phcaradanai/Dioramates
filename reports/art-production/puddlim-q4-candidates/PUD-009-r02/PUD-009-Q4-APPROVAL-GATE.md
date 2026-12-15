# PUD-009 Pearlescent — Q4 Revision 02 Approval Gate

**Status:** `Q4 Revision 02 — Pending Human Visual Approval`  
**Family:** Body Form 03 — Puddlim (Legendary-First Golden Base Pilot)  
**Branch:** `art/puddlim-q4`  
**Previous Revision Retained:** [PUD-009-r01/](../PUD-009-r01/)  
**Live Egg Pool / `content/creatures/families.json`:** Unchanged (provisional candidate not registered in live approved pool).

## Revision 02 Visual Evidence Boards

- **Reference vs R01 vs R02 (Cycles + Three.js WebGL2):** [PUD-009-R02-Reference-vs-Revisions.png](PUD-009-R02-Reference-vs-Revisions.png)
- **Feature & Material Close-Ups (Pearls, Mother-of-Pearl Tail, Side Fin R01 vs R02, Organic Foot Transition):** [PUD-009-R02-Feature-Comparison.png](PUD-009-R02-Feature-Comparison.png)
- **Locomotion Validation (Walk / Hop / Land Squash) & Desktop Gameplay Scale (`128 px` / `96 px` / `64 px`):** [PUD-009-R02-Animation-and-Desktop.png](PUD-009-R02-Animation-and-Desktop.png)
- **Multi-Angle Inspection (Front / Side / Rear, Cycles & Three.js):** [PUD-009-R02-Multi-Angle.png](PUD-009-R02-Multi-Angle.png)

## Revision 02 Changes Implemented

1. **Natural Pearl Head Buds (`PUD-009_pearl_l/r`):** Switched from uniform lilac tint to creamy pearl-ivory core with facing-angle rose-pink, aqua-cyan, and orchid-lavender nacre orient (`Mat_PUD-009-Q4_Pearl` in Cycles + `applyNacreOptics` in Three.js r187) and controlled dual-layer polish (`Roughness 0.14`, `Clearcoat 0.90–0.95`, zero excessive transparency).
2. **Mother-of-Pearl Tail (`PUD-009_tail`):** Sculpted fuller semicircular 4-lobed fan (`110°` span, `tip_round_exp=0.35`, `groove_exp=1.32`, plump rounded outer rim) with pronounced convex lobe ridges and crisp smooth radial grooves; calibrated `Mat_PUD-009-Q4_Shell` for solid polished nacre luster with directional iridescence and wired `COLOR_0` cleanly on GLB export.
3. **Forward Side Fin Placement (`PUD-009_fin_l/r`):** Moved forward near the rosy cheeks and directly above the front feet (`y = -0.122`, `z = 0.178`) with a fuller rounded 3-lobed shell silhouette, smooth collar seating, and clear desktop visibility.
4. **Organically Integrated Feet (`PUD-009_foot_fl/fr/bl/br`):** Rebuilt as short, plump rounded nub feet (`~5.4 cm` radius, softly flattened ground pad at `z = 0.0`), sampling `eval_body_base_srgb` directly at the attachment boundary and sharing the exact body material roughness/sheen/clearcoat/iridescence. Extended internal foot roots `+9.2 cm` inside the body so idle, walking, turning, hopping, and landing squash animations exhibit zero seams or gaps.

## Technical Validation Summary

| Check | Result | Evidence |
|---|---|---|
| Blender 5.3 Source & GLB Export | **PASS** | `assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.blend` & `.glb` |
| Triangle Budget (`<= 14,000` tris) | **PASS** (`13,428` tris across 13 meshes) | `qa-report.json` |
| Metric Scale (`<= 1.00 m`, grounded `z = 0.0`) | **PASS** (`0.5519 × 0.9129 × 0.4759 m`, `ground_z = 0.0`) | `qa-report.json`, `threejs/runtime-stats.json` |
| Blender Asset QA (`qa_check.py --profile game`) | **PASS** (`0` errors, `0` warnings, `0` z-fighting, `0` floating, `0` back-to-back, `0` UV overlap) | `qa-report.json` |
| Khronos `gltf-validator` | **PASS** (`0` errors, `0` warnings) | `khronos-report.json` |
| Three.js r187 WebGL2 Runtime & Animation Parity | **PASS** (0 WebGL/shader errors; verified Walk, Hop, Land, and 128/96/64 px desktop scale; `COLOR_0` active) | `threejs/runtime-stats.json`, `threejs/*.png` |
| Skill Integrity (`npm run skills:verify`) | **PASS** (64 registered skills verified) | CLI run |

## Known Minor Notes

1. **Closed-Eye Expression (Intentional Reference Fidelity):** PUD-009 preserves the authoritative reference's sleepy closed U-eyes (`Mat_CUR-010-Q2_Ink`); `T_SignatureEye_Standard.png` open Signature Eyes apply to open-eyed Puddlim variants in Phase P02 after human approval.
2. **Runtime Integration Held:** `PUD-009-q4-source.glb` and the `applyNacreOptics` hook remain in the candidate review tools and have NOT been wired into `public/assets/creature/variants/puddlim/` or `src/render/variantRig.ts` pending human visual approval of Revision 02.
