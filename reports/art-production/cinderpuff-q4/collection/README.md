# Cinderpuff Q4 collection

**Q4 — Pending Final Collection Human Approval**

[Catalog, clay and finish](rarity.png) · [Cycles](cycles.png) · [Three.js](neutral.png) · [Habitat](desktop.png) · [Native sizes](sizes.png) · [Motion](motion.png) · [Gold comparison](gold.png)

The [manifest](manifest.json) binds the eight catalog cells to source and runtime hashes, dimensions, mesh counts and review notes. The Cinderpuff catalog is the family image supplied under mons. Each review uses its individual cell. The existing live roster and approval records remain unchanged.

| Candidate | Rarity | Triangles | Review focus |
|---|---|---:|---|
| [001 Original Cinderpuff](CIN-001/review.png) | Common | 7,732 | Coral horn taper |
| [002 Toastie](CIN-002/review.png) | Common | 8,532 | Closed eyes and higher spiral |
| [003 Sootkin](CIN-003/review.png) | Common | 10,952 | Tighter smoke curl and clustered tail |
| [004 Magmellow](CIN-004/review.png) | Uncommon | 8,832 | Faceted horns, brow contact and molten band |
| [005 Sunflare](CIN-005/review.png) | Uncommon | 9,752 | Longer flank rays and open smile |
| [006 Blue Ember](CIN-006/review.png) | Rare | 11,852 | Twin flame sweeps merge in the smallest view |
| [007 Obsidian](CIN-007/review.png) | Epic | 10,612 | Upright mane and small dark eyes at 64 px |
| [008 Solstice](CIN-008/review.png) | Legendary | 12,092 | R03 champagne gold and lavender tip |

## Golden Base

Use the [production scripts](../../../../tools/assets/cinderpuff_q4/) and [SolarGold recipe](../../../../assets/creature/variants/cinderpuff/CIN-008-solstice-q4-r03/SolarGold.json). The starting source is Solstice R02 at 3fa5259. Its conditional acceptance covers the anatomy. R03 retains all meshes, UVs, object transforms and sockets, including all three flame lobes. See the [geometry hashes](CIN-008/geometry-lock.json). Material slot names retain R02 identifiers for the optical export mapping.

Preserve the rounded triangular body and four pads with buried shoulders. Keep the sole at zero. Derive side markings and cheek masks in azimuth and height UVs. Use the Curlet Signature Eye kit with raycast seating, or capped projected ink for closed expressions. The direct linear gradients follow the Celestip approach. Pearlescent supplies the capped sweep and eye helpers. Start tapered horns below the body surface. Vary ring count, curvature and root placement for rock, smoke and flame. The crest has overlapping volumes and the crescent follows a single returning arc. Keep the five sockets and shared native pose system.

SolarGold combines direct linear vertex pigment with a polished coat. Horn and crescent metalness are 0.61 and 0.53, roughness 0.285 and 0.265, coat 0.45 and 0.53, glTF film strength 0.055 and 0.155. Neither transmits or emits. The crest retains transmission and volume. Keep environment intensity inherited from each existing lighting setup. The studio highlights are softer than Cycles, and the horn roots reflect warmer peach in Cycles. The pink and lavender pigment is localized near the tip. Thin film is uniform per material and varies with viewing angle.

## Evidence and limits

Blender 5.3 game QA reported zero errors, zero floating pieces, zero z-fighting and ground at 0 m for all eight. The six open-eye models retain the Golden Kit's stacked eye UVs, two warnings each. Preserve the shared painted texture and avoid baking independent sides into that layout. Khronos reported zero errors and warnings. Each folder contains model, blender-qa, khronos and runtime JSON, packed-source render views, clay and neutral captures, gameplay frames and a full diorama.

Three.js r187 ran the exported GLBs in Chromium WebGL2 with SwiftShader using PocketWorld desktop mode. Each candidate walked and turned on a navigable target and completed anticipation, airborne, recovery and grounded phases. The motion sheet samples those actions. This checks the shared physics path at the spawn, without exhaustive collision coverage or hardware GPU timing. The gameplay board crops the same region of each 800 × 600 capture. The sizes sheet uses projected creature height with extra canvas margin.

The build and 77 focused tests passed. All 64 registered skills verified. The full check passed 660 of 661 tests on rerun. An earlier motion timeout during rendering did not recur. The existing hybrid_tree_v1 navigation assertion at tests/hybridPhysics.test.ts line 80 failed (2.84 m versus under 0.3 m). Production smoke stopped at technical-qa-engineer invalid autoload. The origin main lookup returned exit 2 with no matching ref.

## Reproduction in PowerShell

Run from the worktree root in a disposable checkout to regenerate candidates. Blender Core runs the builds. The designer-toy, texture-mask and organic-curve guidance is applied in anatomy.py, PBR in collection.py, Blender Asset QA in the loop below and Three.js materials in runtime.js. The review script checks loaded triangle counts, UV attributes, height, motion and validation results before assembling the boards.

~~~powershell
$p = 'tools/assets/cinderpuff_q4'
$b = '.agents/skills/blender-core/scripts/run_in_blender.py'
$r = 'reports/art-production/cinderpuff-q4/collection'
python $b "$p/collection.py" -- 8 1 2 3 4 5 6 7 --render
$ids = 1..8 | ForEach-Object { "CIN-00$_" }
foreach ($id in $ids) {
  $file = (Get-Content "$r/$id/model.json" -Raw | ConvertFrom-Json).blend
  python $b --blend $file .agents/skills/blender-asset-qa/scripts/qa_check.py -- --profile game | Set-Content "$r/$id/blender-qa.json" -Encoding utf8NoBOM
}
node "$p/proof.mjs" @ids
node "$p/review.mjs"
~~~
