# PUD-009 Pearlescent — Q4 Human Visual Approval Gate

**Status:** `Q4 — Pending Human Visual Approval`  
**Family:** Body Form 03 — Puddlim (Legendary-First Golden Base Pilot)  
**Branch:** `art/puddlim-q4`  
**Live Egg Pool / `content/creatures/families.json`:** Unchanged (provisional candidate not registered in live approved pool).

## Visual Evidence Boards

- **Reference vs Production (Cycles + Three.js WebGL2):** [PUD-009-Reference-vs-Production.png](PUD-009-Reference-vs-Production.png)
- **Multi-Angle Inspection (Front / Side / Rear):** [PUD-009-Multi-Angle.png](PUD-009-Multi-Angle.png)
- **Anatomical & Material Close-Ups (Closed U-Eyes, Pearls, Side Fin, Shell Tail):** [PUD-009-Closeups.png](PUD-009-Closeups.png)
- **Desktop Gameplay-Scale Preview (128 px / 96 px / 64 px):** [PUD-009-Desktop-Scale.png](PUD-009-Desktop-Scale.png)

## Technical Validation Summary

| Check | Result | Evidence |
|---|---|---|
| Blender 5.3 Source & GLB Export | **PASS** | `assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.blend` & `.glb` |
| Triangle Budget (`<= 14,000` tris) | **PASS** (`11,316` tris across 13 meshes) | `qa-report.json` |
| Metric Scale (`<= 1.00 m`, grounded `z = 0.0`) | **PASS** (`0.5619 × 0.9088 × 0.5004 m`, `ground_z = 0.0`) | `qa-report.json`, `threejs/runtime-stats.json` |
| Blender Asset QA (`qa_check.py --profile game`) | **PASS** (`0` errors, `0` warnings, `0` z-fighting, `0` floating, `0` back-to-back, `0` UV overlap) | `qa-report.json` |
| Khronos `gltf-validator` | **PASS** (`0` errors, `0` warnings) | `khronos-report.json` |
| Three.js r187 WebGL2 Runtime Parity | **PASS** (0 console/runtime errors, clean nacreous iridescence & soft shadows) | `threejs/runtime-stats.json`, `threejs/*.png` |
| Skill Integrity (`npm run skills:verify`) | **PASS** (64 registered skills verified) | CLI run |

## Material Breakdown

Full Blender Cycles & Three.js r187 parameters are recorded in [material-recipe.json](material-recipe.json):

- **`Mat_PUD-009-Q4_Body`:** 2048×2048 sRGB UV-baked BaseColor (`#E7EEF2` ivory-blue → `#B6DED8` aqua-mint dorsal band → `#D7C8EB` orchid-lavender rump, cubic Bézier congenital pearl waves & dots, Gaussian-blurred flush rosy blush) + 1024×1024 Non-Color ORM (`R=AO`, `G=Roughness 0.35–0.62`, `B=Metallic 0`). Soft satin vinyl with subtle lavender sheen and thin-film iridescence.
- **`Mat_PUD-009-Q4_Pearl`:** Lustrous cultured pearl vertex-colored orbs (`Roughness 0.10–0.12`, high clearcoat, soft iridescent nacre).
- **`Mat_PUD-009-Q4_Shell`:** Sculpted 3-lobed side fins and 4-lobed scalloped shell tail with milky mother-of-pearl iridescence (adapted from approved Celestip/Aurorabloom optics for Pearlescent's opaque-luminous nacre rather than dark clear glass).
- **`Mat_PUD-009-Q4_Foot`:** Satin pearlescent grounded nub feet with vertical lavender-to-ivory gradient.
- **`Mat_CUR-010-Q2_Ink`:** Reused directly from approved `CUR-010` Q4 foundation for the sleepy closed U-eyes and U-smile (preserving the reference's closed-eye expression per permanent production rules).

## Honest List of Known / Minor Discrepancies

1. **Shell Tail Lobe Count / Edge Crispness:** The reference sheet's scalloped tail has slightly broader, flatter-faced petal ribs with a subtle warm peach bounce on the lowest lobe; our 3D shell tail is slightly more deeply fluted and slightly cooler lavender under neutral WebGL2 lighting.
2. **Side Fin Contrast in Front View:** Because the side fins sweep smoothly backward along the flanks, only their outer scalloped silhouette edges peek out in the dead-on front view (consistent with the 3/4 reference proportions).
3. **Closed-Eye Expression (Intentional Reference Fidelity):** PUD-009 depicts sleepy closed U-eyes on the authoritative reference sheet rather than open Signature Eyes; `Mat_CUR-010-Q2_Ink` was reused for the closed-eye strokes while `T_SignatureEye_Standard.png` will be applied on open-eyed Puddlim variants (`PUD-001`, `PUD-002`, `PUD-004`, `PUD-005`, `PUD-006`, `PUD-008`) in Phase P02 after human approval.
4. **Runtime Integration Held:** `PUD-009-q4-source.glb` has NOT been staged into `public/assets/creature/variants/puddlim/PUD-009.runtime.glb` or wired into `src/render/variantRig.ts` yet, awaiting human visual approval before Phase P02 and integration.
