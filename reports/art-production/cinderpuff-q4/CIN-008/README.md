# CIN-008 Solstice — Q4 Pending Human Visual Approval

Legendary native variant, Body Form 04, Thermal & Volcanic Spirits. The Q4 pilot is packaged for review on `art/cinderpuff-q4`. The remaining seven variants are outside this review gate.

## Review images

- [Catalog and previous revision comparison](comparison.png) · [Full authoritative board](../../../../assets/references/mons/Cinderpuff/Cinderpuff%20Collection%20Character%20Catalog.png) · [Original body-form reference](../../../../assets/references/mons/Pastel%20Apricot%20Monster%20with%20Coral%20Horns.png)
- Cycles [three-quarter](hero.png), [front](front.png), [side](side.png), [rear](rear.png), [horn](horn.png), [crest](crest.png), [tail](tail.png)
- Three.js [neutral](three-neutral.png), [front](three-front.png), [side](three-side.png), [rear](three-rear.png), [matte clay](three-clay.png), [matched R2](three-previous.png)
- Shared desktop world [diorama](game-diorama.png), [idle close-up](game-idle.png), [walk](game-walk.png), [turn](game-turn.png), [hop](game-hop.png)
- [128, 96 and 64 px](desktop-scale.png) at native pixel size using the desktop lighting rig at 09:30 and a fixed 45° yaw, 33° pitch

The eight catalog cards agree with the authoritative manifest on ID, name and rarity. The Cinderpuff reference directory contains the eight cards on one sheet. The master and family handoffs resolve the individual image to the catalog card. `reference.png` reproduces that card's artwork crop. The text handoff suggests importing open Signature Eyes, while the authority for the pilot, the catalog and the manifest, specifies closed U-eyes. The build preserves the R2 expression and appends the actual approved Curlet ink material from the Golden Components blend.

The Q4 silhouette retains the R2 primary body, closed eyes, calm smile and four rounded feet. The belly and foot shoulders meet more deeply. Painted blush replaces the cheek discs. The three curved flame lobes, twin curved horn buds and lateral crescent tail are volumetric and visible with emission disabled. The UV albedo carries the cream flank ribbon, diamond highlights and soft rosy cheeks. The catalog and the R2 captures guided scope, and the before/after Cycles and Three.js pairs use fixed cameras within each renderer.

## Materials

| Part | Recipe | Runtime binding |
| --- | --- | --- |
| Body and feet | White Gold Pearl | sRGB body paint, matching dielectric foot coat and subtle thin film |
| Three crest lobes | Crest Pearl | Linear vertex pigment, 16% transmission, white-to-peach/lilac tips |
| Horns and tail | Champagne Solar Crystal | Linear vertex pigment, 32% transmission, warm gold with a pearl-pink tail tip |
| Eye arcs and smile | Curlet Q4 ink | Directly inherited approved Blender material |

The material recipe adapts the dielectric coat and thin film studied in the Pearlescent R03 and Celestip records. The rounded anatomy uses low transmission and stock glTF material extensions through the shared loader. Celestip's convex-facet shader assumes cut gemstones and would also suppress the warm Solar pigment under its standard profile. The preview material called `ChampagneSolarGlass` in the GLB keeps the authored optics through the legacy loader. The build adds `KHR_materials_iridescence` to the export because the Blender export in use omitted the source thin film. Three.js resolves the pearl, crest, and solar strengths to 0.24, 0.38, and 0.33. Emission is zero on every part.

## QA and motion

- Blender 5.3 game-profile QA passed with zero errors and warnings, no detached components, zero z-fighting pairs and a 0 m ground origin. The source has 14 meshes and 12,092 triangles. Measured dimensions are 0.663 × 0.777 × 0.646 m in Blender XYZ, front −Y and up +Z. The GLB uses glTF Y-up. [Blender audit](blender-qa.json) · [Source dimensions by part](model.json)
- Khronos validation found zero errors and warnings. Informational records describe unused UV attributes on untextured parts. The albedo is packed in the Blender source and embedded in the GLB. WebGL2 verified the embedded sRGB map, linear color attributes, clearcoat, transmission and film through `NativeVariantRig`. [Khronos report](khronos.json) · [WebGL2 material and motion data](runtime.json)
- The preview uses an in-memory desktop roster and the normal `PocketWorld` collider and navigation. It found a walkable route, turned about 59°, travelled 0.35 m, and completed a 0.15 m rise through anticipation, flight, recovery and grounded states. The alternate close-up uses the existing creature-follow framing. The current native variant rig squashes and moves the entire model as one unit. The captures verify its existing walk and hop behavior and provide no separate foot or tail articulation.
- **Visual review points.** The uppermost lobe overlaps the middle lobe in the three-quarter view. The silhouette reads most clearly in side and rear views. The pilot has a taller triangular body and a slimmer, more open crescent than the catalog illustration. The flank diamonds are quiet at 64 px. The glass is warmer in the gameplay views and the coat appears softer in the neutral runtime view than in Cycles. The retained eye arcs can stand proud when seen edge-on.
- Browser run used Chromium WebGL2 with SwiftShader and the desktop-mode world. Hardware GPU timing and OS-window presentation were outside this capture. The asset meets the 14,000 triangle budget. Hardware frame time was unmeasured.
- All 28 approved Curlet, Pipkin and Puddlim variants were verified through the native registry and spawn tests against local `main` at `feed1c9`. The original checkout supplied two untracked fixture directories via local worktree junctions. The remote exposed no `main` ref. All 22 focused tests passed. The full check reached 660 passing tests and the baseline `hybrid_tree_v1` navigation assertion failed. Production smoke stopped at its baseline OMP health check because the technical QA role's comma-separated autoload string is invalid. These failures predate the pilot.

## Skills and reusable components

| Applied skill | Execution evidence |
| --- | --- |
| `blender-core` | Headless authored build, packed source, metric GLB and Cycles proof |
| `stylized-designer-toy-art` | Kept the R2 single body and checked its toy silhouette in clay and at the three desktop pixel sizes |
| `blender-texture-masks` | Created an sRGB body albedo with UV masks for blush, ribbon and diamonds |
| `blender-organic-curves` | Rounded Catmull–Rom sweeps using the Pearlescent R03 closed tube and caps |
| `blender-pbr-materials` | Blender dielectric recipes, direct embedded sRGB albedo and linear pigments |
| `blender-asset-qa` | Game-profile source audit. The swept crest and tail were reviewed in close-up |
| `threejs-materials` | Compiled the actual GLB materials in Three.js r187 for neutral and desktop renders |

The reusable inputs are the R2 Cinderpuff body, feet and sockets, Curlet's approved ink, the Pearlescent R03 swept anatomy and matched Cycles studio, and the Celestip pigment and material parity checks. There is no live Creature Egg registration for the Q4 asset. The 28 approved creatures and the existing Cinderpuff R2 pool still ship from the live registry.

## Files and reproduction

[Blender source](../../../../assets/creature/variants/cinderpuff/CIN-008-solstice-q4/CIN-008-q4-source.blend) · [Runtime GLB](../../../../assets/creature/variants/cinderpuff/CIN-008-solstice-q4/CIN-008-q4.runtime.glb) · [Material recipes](../../../../tools/assets/cinderpuff_q4/solstice-materials.json) · [Production manifest](manifest.json)

From the root with the existing project dependencies, Blender 5.3 and Chrome installed:

```powershell
$b = 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe'
$p = 'tools/assets/cinderpuff_q4'
& $b -b --python-exit-code 1 -P "$p/build.py"
& $b -b --python-exit-code 1 -P "$p/build.py" -- --render
& $b -b --python-exit-code 1 -P "$p/build.py" -- --render --baseline
node "$p/proof.mjs"
node "$p/boards.mjs"
```

Use the source game-profile QA command to refresh the Blender report. The command prints the raw audit after the `@@JSON@@` marker.

```powershell
& $b -b 'assets/creature/variants/cinderpuff/CIN-008-solstice-q4/CIN-008-q4-source.blend' --python-exit-code 1 -P .agents/skills/blender-asset-qa/scripts/qa_check.py -- --profile game
```
