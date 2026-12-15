# Celestip · Aurora Opal in Three.js

**14 December 2026 · Optical candidate for human review.** The approved models remain frozen at `4ce90ab`. Commit `8baa6e1` records the human decision and locks 41 files. Only the presentation of PIP-009 is under review. No Studio approval or release action has been taken.

[Before and after](Celestip-Before-After.png) · [Shared desktop camera](Celestip-Desktop.png) · [Matched heights](Celestip-Matched.png) · [Side and reverse angles](Celestip-Angles.png) · [Pair](Celestip-Pair.png)

## What was lost

The Blender audit opened the approved CUR-010 and PIP-009 Q4 sources separately. Their crystal node graphs match, including the Color layer, Hue/Saturation with saturation 0.78 and value 1.19, 20% clear mix, Principled transmission 0.90, 500 nm film, film IOR 1.48, dispersion scale 0.20 at Abbe 42, and volume absorption at density 0.65. The full records are in `CUR-010-q4-source.blend.json` and `PIP-009-q4-source.blend.json`.

The exported GLB preserves the paint, but all seven crystals have a white first color set. GLTFLoader maps it to `color`. The mint to lavender pigment arrives as `color_1`, which the original physical shader ignores. See the per-channel ranges in `before/PIP-009/runtime.json`. The original loader also applies the same non-frost physical settings to named crystals on Snowdrop. The shared 0.21 m path and blue absorption flatten differences in size. Three r187 selects the maximum film thickness without a thickness map. Simply raising iridescence would have little effect because it already equals one.

## Reusable recipe

1. **Verify the pigment.** Read the material graph in the approved source. Inspect both decoded color sets and their ranges. Only select a secondary attribute if it holds the actual linear pigment. Never apply a second sRGB conversion. The active selector in `src/render/variantRig.ts` requires PIP-009 and `aurora_opal_gem`. The body also requires the exact name `PIP-009_body`. Other creatures retain their existing path.
2. **Keep the review material.** Reuse the native MeshPhysicalMaterial block derived from `tools/assets/render_cur010_candidates_threejs.mjs` under `cand_c` and the `aurora_opal_gem` library preset. The base uses roughness 0.055, IOR 1.49, transmission 0.88, dispersion 0.28, clearcoat 1 at roughness 0.018, film IOR 1.48, film strength 1 and range 260–540 nm. Keep the material's environment setting of 1.62 and let the active scene drive lighting. Preserve the 6% clear mix toward linear [0.95, 0.965, 1]. For this warm studio the pigment gains are [1.03, 1.15, 1.25]. These gains and the following reflection weights are visual tuning specific to Celestip.
3. **Give each cut a path length.** In `src/render/celestipOptics.ts`, derive up to 28 supporting planes per convex stone from large, distinct triangle directions at load time. Only read the buffers. Intersect the refracted ray with these planes in local space, transform normals with the inverse transpose and use the actual orthographic view direction. The first hit sets the thickness for Three's dispersed scene sample. Mix the original #b8c4ff attenuation 76% toward Blender's linear [0.88, 0.91, 1] at 0.22 m attenuation distance. Retain 0.21 m as the reference for the safety cap.
4. **Make the studio move through the gem.** Follow one internal reflection to a second facet and sample the existing prefiltered environment. Use the pigment's red minus green balance to interpolate the film thickness. Evaluate thin-film color again at the internal angle. Soften the critical-angle transition, concentrate highlights at cut intersections and keep highlights tied to the environment. Earlier continuous bright seams made the ears look gridded. The final version favors isolated corners. No overlay, particles, extra lights, emitters, added geometry or additional render pass.
5. **Keep the paint soft.** Clone the body material with the same 2048 sRGB base and 1024 linear ORM. Retain its original sheen and modulate it toward a lavender satin. Film strength starts at 0.08 and reaches 0.21 over the existing gold and lavender pigments. Coat rises from 0.21 to 0.45 there. The filtered color selects the paint without redrawing its boundaries. Exclude cheeks using the coordinates from `tools/assets/gen_pip009_q4_textures.py` in glTF axes and fade back to the original sheen and 0.08 coat. The eye, mouth and foot materials bypass these changes.
6. **Revalidate each family.** Replace only the local pigment selection, scale limits and paint masks after inspecting the new source. The plane approximation assumes closed, convex cuts. Concave clusters need separate treatment. This implementation targets Three r187 WebGL2 shader chunks. Rerun the shader tests and real browser proof on updates. Budget two 28-plane loops per visible gemstone fragment and profile on the target GPU before a wider rollout.

## Evidence and review limits

The proof bundles the original loader from `4ce90ab` for the before run and the working loader for the after run. Both call `registerVariantModel` and `NativeVariantRig` on the same runtime GLBs. Chrome WebGL2 via SwiftShader runs the project's `LightRig`, `sampleTime`, studio environment, neutral tone mapping, PCF shadows and a neutral review floor at 09:30 game time. Exposure is 1. The proof omits gameplay UI, post effects and the Electron window. No hardware frame time was measured.

- The hero angle uses −33° yaw and 10° elevation. The alternate views use −76° and +22° yaw. Left is before and right is after on the angle sheet.
- The shared-camera sheet renders both creatures together at 28° elevation with Snowdrop on the left. Rows frame Snowdrop at 128, 96 and 64 pixels. Celestip is naturally a little shorter. The matched sheet separately frames each model at exactly those heights. Frames are pasted at original pixel size.
- At 64 px the pink to mint ear color and bright cuts carry the distinction. The brow crystals are tiny. The pearl effect on the stars and flower is easiest to see at the larger views. At some angles the regular cuts still form crossing reflections. The cream backdrop influences the transmitted hue. Screen-space refraction and the second environment sample approximate the optical depth of the Blender material.
- `verification.json` records matching before/after hashes for six independent Snowdrop PNGs, the seven active gem programs and zero Khronos errors or warnings for both GLBs. Body, UVs, expression and sockets remain in the original files. `blender-qa.json` retains 19 inherited split-vertex, overlapping UV and n-gon warnings. The mode is read-only. `locks.json` covers the wider non-regression check.
- Applied `blender-pbr-materials` to compare both node chains, `threejs-materials` to retain the physical pass, color spaces and filtered reflections, and `blender-asset-qa` to inspect the source under the game profile. Exact skill file hashes are recorded in `verification.json`.

### Test result

The focused suites passed all six tests. The full check passed 645 of 646 tests. The hybrid tree navigation assertion at `tests/hybridPhysics.test.ts` still measures 2.83959335598494 m against the 0.3 m threshold, identical to the original failure in `../pipkin-q4-candidates/baseline-tree-test.txt`. See `focused-tests.txt` and `full-check.txt`. No navigation changes were made.

## Repeat from the repository root

The loop audits both approved sources. The wrapper emits the JSON payload from the audit script. PowerShell 7, Blender 5.3, Chrome, the installed project dependencies and Pillow with Segoe UI were used.

```powershell
$b = '.agents/skills/blender-core/scripts/run_in_blender.py'
$a = 'tools/assets/celestip'
$o = 'reports/art-production/celestip-optics'
$g = 'assets/creature/variants/pipkin/PIP-009-celestip-q4/PIP-009-q4-source.blend'
$c = 'assets/creature/variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.blend'
foreach ($file in @($g,$c)) {
  $name = Split-Path $file -Leaf
  python $b --blend $file "$a/audit.py" | Set-Content -Encoding utf8 "$o/$name.json"
}
python $b --blend $g .agents/skills/blender-asset-qa/scripts/qa_check.py -- --profile game | Set-Content -Encoding utf8 "$o/blender-qa.json"
python tools/assets/pipkin_q4/locks.py
node "$a/proof.cjs"
node "$a/verify.mjs"
python "$a/boards.py"
node node_modules/vitest/vitest.mjs run tests/celestipOptics.test.ts tests/nativeVariants.test.ts
```
