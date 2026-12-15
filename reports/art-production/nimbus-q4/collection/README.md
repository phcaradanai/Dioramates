# Nimbus Q4 · Body Form 05

**NIMBUS Q4 — PENDING FINAL COLLECTION HUMAN APPROVAL**

[Reference and rarity](rarity.png) · [Cycles](cycles.png) · [Three.js](neutral.png) · [Gameplay](desktop.png) · [Silhouettes](silhouettes.png) · [128, 96 and 64 px](sizes.png) · [Details](details.png) · [Motion](motion.png) · [Manifest](manifest.json)

All eight are R01 candidates on art/nimbus-q4, based on main 4e8535c. No Nimbus Q4 file is bound to the live registry. Both eggs exclude Nimbus pending the family decision. Existing Nimbus saves retain their R2 models.

| Individual comparison | Tier | Tris | Height | Review focus |
|---|---|---:|---:|---|
| [NIM-001 Original Nimbus](NIM-001/review.png) | Common | 7,924 | 52.0 cm | The lower billows extend farther down |
| [NIM-002 Drizzle](NIM-002/review.png) | Common | 9,044 | 52.0 cm | Droplets are narrower and their highlights move |
| [NIM-003 Peachsky](NIM-003/review.png) | Common | 8,284 | 56.7 cm | The forelock sits higher |
| [NIM-004 Breezy](NIM-004/review.png) | Uncommon | 9,824 | 56.4 cm | The spiral shortens in profile |
| [NIM-005 Thunderbun](NIM-005/review.png) | Uncommon | 8,408 | 53.7 cm | Bolt tips are more angular |
| [NIM-006 Haloft](NIM-006/review.png) | Rare | 8,684 | 58.6 cm | The halo reads warmer |
| [NIM-007 Rainbowisp](NIM-007/review.png) | Epic | 9,724 | 52.0 cm | The three tail colors overlap at gameplay scale |
| [NIM-008 Nebuloom](NIM-008/review.png) | Legendary | 9,644 | 58.1 cm | The opals are bluer in Three.js |

The supplied [catalog](../../../../assets/references/mons/Nimbus/Nimbus%20Collection%20Mascot%20Catalog.png) is the only image in the Nimbus reference folder. The individual comparisons use its eight cells. The [base reference](../../../../assets/references/mons/Cute%20Chibi%20Cloud%20with%20Rosy%20Cheeks.png) defines the paired feet and cloud mass. The master handoff and registry agree on names, IDs and tiers.

## Reusable production choices

- [Cloud shell](../../../../tools/assets/nimbus_q4/cloud.py) intersects radial rays with six smoothly blended ellipsoids and relaxes the resulting rings. One continuous 5,040-triangle body carries the sky gradients, cheeks, flank designs and open mouths on a 1024² sRGB map. Its UVs have 97.3% coverage and zero measured overlap. Keep the seam on the back. The Technique Library records this as a trial.
- [Anatomy and recipes](../../../../tools/assets/nimbus_q4/collection.py) reuse Pearlescent's belly-seated rounded foot helper, Curlet Signature Eyes and ink, Cinderpuff's capped sweeps and Celestip's linear pigment approach. Peachsky uses happy arcs. Haloft and Nebuloom use closed eyes. The three cloud curls have different root positions and paths. Thunderbun uses beveled lightning profiles.
- The body stays opaque. Drizzle limits transmission to the drops. Haloft uses a warmer satin metallic arch. Rainbowisp and Nebuloom use the existing thin-film export helper. Nebuloom uses Mat_CUR-010-Q4_Crystal from the frozen CUR-010 source because the reusable kit lacked that material. NativeVariantRig replaces it with the existing opal shader, which has stronger transmission and bluer absorption than Cycles. The embedded vertex pigment survives. No optional effects or global lighting changes were used.
- The shared Nimbus glide profile drives the whole attached model through NativeVariantRig. Rigid appendages follow the same squash, lean, turn and lift. There are no independent appendage springs or new flight mechanics. The manifest links the actual candidates by hash, outside public assets.

## Technical evidence

Each folder includes model.json, contact.json, blender-qa.json, khronos.json, runtime.json and the underlying captures. Blender 5.3 Cycles rendered the reimported GLB. The shared Three.js r187 renderer ran in Chrome WebGL2 with SwiftShader. The habitat shots use PocketWorld desktop mode and normal gameplay lighting. The habitat board is a common crop. See game-diorama.png and game-idle.png in each folder for the full frames.

- All eight passed Blender game QA at 0 m ground with zero floating parts, coplanar overlaps and errors. The five open-eye variants retain the two intentional stacked eye UV warnings per model. The eye texture is shared across the dome. Do not bake independent sides into those UVs.
- The [contact check](../../../../tools/assets/nimbus_q4/contact.py) verifies a connected graph of intersecting triangles back to the body for every visible mesh. The body has one closed island, consistent winding and no degenerate faces. All eight Khronos reports have zero errors and warnings.
- The shared habitat test checked walkability, path and line of sight at spawn, then exercised idle, turn, movement, hop, recovery and grounded landing. The route is a local smoke test. It does not exhaustively test all terrain or obstacles.
- Runtime models have 6–10 meshes and 4–5 material identities. Full-scene sampled calls were 174–180 for opaque variants, 265 for Drizzle and 269 for Nebuloom with transmission. These are scene counters, not isolated model costs. Hardware GPU time and frame budgets remain unverified.
- Build and 132 focused tests passed. The full check passed typecheck, validation, formatting, schemas, Bible sync and 64 skill hashes. Vitest passed 660 of 661. The existing hybrid_tree_v1 distance assertion failed at tests/hybridPhysics.test.ts line 80. Production smoke stopped on technical-qa-engineer invalid autoload. The origin main lookup returned no ref. Local main remains available.
- The hard-surface skill guided the bevel selection. Native BMesh executed the bevel, with no optional modifier-stack scripts. Project skill uses and evidence are in content/skills.json. The local designer-toy, texture-mask and organic-curve instructions informed the silhouette, paint and sweep construction.

## Reproduction

Run in a disposable checkout with the existing dependencies, Blender 5.3 and Chrome. The shared family capture and board tools live in the Cinderpuff tooling directory. Passing Nimbus IDs and the Nimbus board flag directs all output to this review package.

~~~powershell
$b = '.agents/skills/blender-core/scripts/run_in_blender.py'
$p = 'tools/assets/nimbus_q4'
$r = 'reports/art-production/nimbus-q4/collection'
$ids = 1..8 | ForEach-Object { "NIM-00$_" }
python $b "$p/collection.py" -- 1 2 3 4 5 6 7 8 --render
python $b "$p/contact.py"
foreach ($id in $ids) {
  $file = (Get-Content "$r/$id/model.json" -Raw | ConvertFrom-Json).blend
  python $b --blend $file .agents/skills/blender-asset-qa/scripts/qa_check.py -- --profile game | Set-Content "$r/$id/blender-qa.json" -Encoding utf8NoBOM
}
node tools/assets/cinderpuff_q4/proof.mjs @ids
node tools/assets/cinderpuff_q4/review.mjs --nimbus
~~~
