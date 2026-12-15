# Hybrid 2.5D refinement (ADR 0029): provisional, awaiting human review

| Area | Result |
|---|---|
| Ghosting / dark edges | Normal and depth atlas dilated at bake; four trees re-baked; no fringe at zoom 1.8 or while rotating yaw. |
| Impostor to 3D | `auto`: dithered hand-over by zoom and pitch (`visual.lod`), mesh lazy-loaded, same pivot, scale, lighting; shadow proxy then mesh. |
| Wind | Mesh and sprite share the recipe (`trunkBend`, `branchSway`, `flutter`, `rootHold`). |
| Depth | `environment.haze.density` (default 0); parallax = real perspective. |
| Seasons, weather, day/night | Rain, snow, dusk and night checked on hybrid trees (`shot-*.png`). Trees keep baked colours (`seasonal: false`). Leaf emission uses `def.particles`, not recipe anchors. |
| Physics | `tests/hybridPhysics.test.ts`: trees block capsules, navigation as connected as the original, creature walks both sides of each tree, raised-tile crossing. |
| Raised-terrain regression | Reproduced on the original layout: below ~1.2 m/s a creature stalled at every one-level ledge (Rapier autostep needs leftover translation). Fixed with a 6 cm probe kept only if it climbs and touches no boundary collider; step height and colliders unchanged; waterline test still passes. |
| Workflow | Studio Hybrid panel: Import, Bake, Motion Preset, Collider and Anchors, Preview, Approve (human, in Review). |
| Composition | `hybrid-grove` reviewed with all four trees and left unchanged. |

## Native Electron (AMD Radeon 860M, hybrid-grove, medium tier, 2 rounds x 20 s, alternating)

| mode | GPU ms | CPU frame ms | triangles | draw calls | working set MB | heap MB | first frame ms |
|---|---|---|---|---|---|---|---|
| mesh (Full 3D) | 6.9 | 2.9 | 1,296,894 | 263 | 765 | 72 | 2309 |
| auto | 2.1 | 2.8 | 338,926 | 275 | 652 | 30 | 2360 |
| layered | 2.0 | 2.9 | 338,476 | 274 | 653 | 30 | 2315 |

Idle phase (30 fps): GPU 7.7 / 2.4 / 2.1 ms, working set 791 / 673 / 668 MB, CPU about 2 % in all. VRAM is not exposed; not measured.
Raw: `native-measurements.json`. Rerun: `vite build && node tools/production/hybrid-desktop-perf.mjs 20 2`.

## Videos (460x430, WebM, recorded from the Studio canvas on the dev server, not the Electron window)

`01-camera-rotation-and-zoom`, `02-wind`, `03-creature-traversal` (creature wanders under its own AI; passing in front of or behind a tree is
covered by the physics tests, not guaranteed in the clip), `04-weather-and-season`, `05-day-night`. I have not watched the clips; they were only checked to be written non-empty.
