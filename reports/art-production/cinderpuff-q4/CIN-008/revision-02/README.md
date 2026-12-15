# CIN-008 Solstice — Q4 Revision 02 — Pending Human Visual Approval

Revision 02 starts from `acf0052` on `art/cinderpuff-q4`. The previous Q4 candidate remains available for comparison. This revision is staged outside the live Creature Egg pool. CIN-001 through CIN-007 are waiting for the human decision on Solstice.

## Visual review

- [Catalog, prior Q4 and Revision 02](comparison.png) · [Full authoritative catalog](../../../../../assets/references/mons/Cinderpuff/Cinderpuff%20Collection%20Character%20Catalog.png)
- [Revised Blender Cycles hero](hero.png) · [Previous Cycles hero](../hero.png) · [Front](front.png) · [Side](side.png) · [Rear](rear.png)
- [Matched Three.js neutral comparison](previous-three-neutral.png) / [Revision 02](three-neutral.png)
- [Matched desktop gameplay comparison](gameplay-comparison.png) · [128, 96 and 64 px comparison](desktop-scale.png)
- [Matched detail sheet](detail-comparison.png) · [Crest](crest.png) · [Horn](horn.png) · [Tail](tail.png)
- [Walk](game-walk.png) · [Turn](game-turn.png) · [Hop](game-hop.png)

Both Cycles revisions use the Q4 studio, exposure and camera presets. The Three.js neutral and gameplay pairs use the original shared renderer with matched cameras, exposure and lighting. The desktop-size comparison keeps the orthographic crop calibrated to the prior candidate, so the two rows at each size share the same metres per pixel. The capture harness supplies the candidate only to a disposable desktop-world roster. Thermal emission and optional creature effects are off.

## Refinements

- **Crest.** Fuller shoulders and adjusted sweep across the three lobes expose the lavender upper tip in the three-quarter view. The lobes use the same capped sweep and triangle count as Q4. The crown's tallest point stays at 0.6464 m.
- **Horns.** The prior horn meshes now carry warmer champagne pigment toward the base and ivory at the tips. A broader coat highlight, partial transmission and shallow absorption retain the color when the studio light moves across the surface.
- **Tail.** The existing crescent and attachment carry a honey-gold base, pale warm midtone, rose transition and lavender tip. The tail uses a separate material with stronger thin film and a longer optical path than the horns.
- **Body.** The face region and painted blush are retained. The flank paint deepens gently toward lavender, increasing contrast around the thicker white-gold ribbon and three larger, soft-edged diamonds. The body coat adds a soft satin highlight. The original foot materials and body, face and foot meshes are preserved.

Pearlescent R03 provided the capped sweeps and lacquered dielectric layering. Celestip provided the direct linear pigment and optical path validation approach. Solstice uses native glTF iridescence, transmission and shallow volume absorption through the standard loader. The paths are fixed material approximations for smooth, rounded components. The Celestip facet shader was designed for cut stones and remains in its original family. [Pearlescent R03 methods](../../../../../docs/handoff/PUDDLIM-GOLDEN-BASE-Q4.md) · [Celestip optical recipe](../../celestip-optics/Celestip-Recipe.md)

| Surface | Roughness | Clearcoat | Film strength | Transmission | Runtime optical thickness |
| --- | ---: | ---: | ---: | ---: | ---: |
| Body satin pearl | 0.46 | 0.43 | 0.22 | 0 | 0 |
| Flame crest | 0.305 | 0.70 | 0.48 | 0.18 | 0.048 m |
| Champagne horns | 0.26 | 0.67 | 0.34 | 0.24 | 0.052 m |
| Crescent tail | 0.245 | 0.74 | 0.56 | 0.29 | 0.075 m |

The upper lobe separates more clearly in the three-quarter view. Its root still overlaps the middle lobe from some angles. At 64 px the primary side diamond and wave carry the flank design, with subtler detail on the far side. Three.js screen-space transmission remains softer than the Cycles reference in neutral lighting.

## Verification

- Blender game-profile QA and Khronos each reported zero errors and zero warnings. Three.js r187 WebGL2 verified sRGB albedo, linear pigment, iridescence, shallow optical thickness, zero metalness and zero emission on the thermal parts. [Source QA](blender-qa.json) · [Khronos](khronos.json) · [Runtime materials and motion](runtime.json)
- The candidate remains **12,092 triangles**, grounded at 0 m, with the same 0.663 × 0.777 × 0.646 m bounds as the prior candidate. The geometry check compares vertex coordinates, faces, UVs and world transforms, including the retained horn and tail objects, root and five sockets. Only the three crest meshes changed. Existing collider and navigation settings supplied the matched walk and hop proof. [Geometry lock](geometry-lock.json) · [Model inventory](model.json)
- All 22 focused tests passed. The full check reached 660 passing tests and the known `hybrid_tree_v1` navigation failure.
- **Existing blockers.** The remote `main` ref remains unavailable from the previous production pass. OMP production smoke retains the prior technical QA autoload configuration error and was carried forward from the previous pass. Hardware GPU timing is unmeasured. The updated visual evidence runs in desktop mode with Chromium WebGL2 and SwiftShader.

## Source, recipes and reproduction

[Editable Blender source](../../../../../assets/creature/variants/cinderpuff/CIN-008-solstice-q4-r02/CIN-008-q4-r02-source.blend) · [Runtime GLB](../../../../../assets/creature/variants/cinderpuff/CIN-008-solstice-q4-r02/CIN-008-q4-r02.runtime.glb) · [Recipe](../../../../../tools/assets/cinderpuff_q4/revision02-materials.json) · [Production manifest](manifest.json)

The project skills applied were `blender-core` for source and export, `blender-organic-curves` for the three closed flame sweeps, `blender-texture-masks` for the flank paint, `blender-pbr-materials` for the optical adjustments, `blender-asset-qa` for the source audit, and `threejs-materials` for decoded GLB values and matched desktop renders.

From the repository root with Blender 5.3, Chrome and the existing Node dependencies:

```powershell
$b = 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe'
$p = 'tools/assets/cinderpuff_q4'
node "$p/revision02-paint.mjs"
& $b -b --python-exit-code 1 -P "$p/revision02.py"
& $b -b --python-exit-code 1 -P "$p/revision02.py" -- --render
& $b -b 'assets/creature/variants/cinderpuff/CIN-008-solstice-q4-r02/CIN-008-q4-r02-source.blend' --python-exit-code 1 -P .agents/skills/blender-asset-qa/scripts/qa_check.py -- --profile game
node "$p/proof.mjs" --revision-02
node "$p/boards.mjs" --revision-02
```
