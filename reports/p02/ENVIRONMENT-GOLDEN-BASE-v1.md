# Environment Golden Base v1 — Curlet’s Secret Garden

**Provisional; not artistically approved.** Scene: [`forest-glade.json`](../../content/scenes/forest-glade.json), layout `secret-garden`. Uses the unchanged [Curlet Golden Base v2](../p01/) in the same `PocketWorld` in Studio and Electron. No new biome, model, renderer, behavior system, or save format.

## Reuse the layout recipe

1. Preserve the metric grid: 1 unit = 1 m, 2 m tiles, 0.25 m elevation increments, a 6 × 6 m habitat. Keep Curlet’s established dimensions and the 100 cm creature cap. Use **Studio → Scene & Tiles → Forest compositions**. `Original glade` retains the previous layout and can be selected without changing any creature, seed, or unlock; preview before saving. The other layout studies remain available.
2. Place the activity route before decoration. From the main camera (+X/+Z), place one tall landmark to the left of center, an open approach through the middle, and lower water and planting to the right. Separate the elevated exploration area from the landmark’s trunk so a clean seam offers both takeoff and landing. Keep passages into the pond’s approach and into sheltered rest on solid ground.
3. Group small plants on shoulders and banks rather than filling the center. Repeat flowers and low forms in irregular groups; keep foreground plants low, water readable, and path endpoints connected. As a first sketch, leave roughly two-fifths of the board in clear activity ground; this is a composition heuristic, not the fraction of cells the capsule can navigate.
4. Treat canopy, trunk, and capsule as three separate envelopes. The canopy shapes the view; use the existing physical trunk contract and check routes against the actual ground-level silhouette too. Use the existing flower, `rest`, and pond points of interest. Leave the reachable landing and approach cells unblocked; do not work around the pond’s water rules or Curlet’s collision controller.
5. Compare at the default desktop size and the supported Studio angles, not just the hero view. A brief pass behind the trunk is acceptable. Persistent occlusion of Curlet, the shore target, or the jumping route is not. Check daylight, golden hour, and the night silhouette before reusing a layout.

## Assets and tools

- Landmark uses the already integrated live mesh of `assets/models_mesh/tree_v3.glb`, via `public/assets/environment/tree-lab/tree_v3.fidelity.glb` and the existing `hybrid_tree_v3` recipe. The install name does not imply impostor mode; the visual recipe uses `mesh`. Do not regenerate, scale down, or overwrite the source. A dense tree bank competed with Curlet in the previous layout; the leaf silhouette and branches were less reliable in the previous close-view impostor study. One intact crown and a low understory were the starting decision, not a new rendering architecture.
- [Blender asset bounds](tree-bounds.json) records all four supplied trees, unmodified source/fidelity hashes, measured canopy footprints and within-capsule-height root/trunk bands. v3 is 3.40 m high with a roughly 3.71 × 3.68 m canopy, at native scene scale. The bounds are measured; the plan footprints alone cannot demonstrate line of sight or in-game collisions.
- Skills used: `blender-core`, `blender-asset-qa`, `threejs-materials`, `game-ai`, `game-feel`, and the project’s first-party [environment-composition](../../.agents/skills/environment-composition/SKILL.md). Existing [Technique Library](../../bible/11-technique-library.md), [scene editor](../../bible/04-tiles-objects.md), and [physical world](../../bible/15-physical-world.md) are the reuse paths. Blender CLI/`bpy` supplied asset measurements; Three.js, Rapier, Playwright, and FFmpeg supplied runtime and motion evidence.

## Visual and landscape sources

| Source | Applied in the garden |
|---|---|
| [Laila: isometric miniature park and ponds](https://laila.sk/isometric_miniature_organic_architecture_park_ponds_with-2023), [PromptBase: Mini Isometric Buildings and Landscapes](https://promptbase.com/prompt/mini-isometric-buildings-and-landscapes), and the additional Isometric Game Asset Environments image | The supplied images show a readable water opening, shoreline planting in pockets, and a high-to-low transition from tall back planting to near banks. Repeat small forms and leave a gap at the approach; keep Curlet, not the pond or canopy, as the main subject. The PromptBase entry was viewed via the user’s attachment after the public page returned HTTP 403. |
| [Preserve FAQ](https://preserve-game.com/faq/) and [Steam screenshots](https://store.steampowered.com/app/2109270/Preserve/) | Connected modular ground, grouped habitats and legible changes in elevation. |
| [Tiny Glade screenshots](https://store.steampowered.com/app/2198150/Tiny_Glade/) | Plant the shore in pockets and leave water exposed; use lighting, not additional bright objects, to change the mood at night. |
| [LEGO Builder’s Journey](https://www.lightbrick.com/builders-journey) | One recognizable landmark and enough breathing room to read the route on a small screen. |
| [UF/IFAS principles](https://ask.ifas.ufl.edu/publication/MG086), [arranging plants](https://ask.ifas.ufl.edu/publication/EP449), [planting plans](https://ask.ifas.ufl.edu/publication/EP456) | Asymmetrical balance, mature plant dimensions, graduated height and irregular repeated groups organized around use areas. |
| [Level Design Book: composition](https://book.leveldesignbook.com/process/blockout/massing/composition) and [landscape](https://book.leveldesignbook.com/process/blockout/massing/landscape) | Shape and void hierarchy; a physically connected route reads as continuous terrain, not isolated display stands. |

References guide arrangement only. Dioramates’ original rounded tile concept and supplied models define its visual identity.

## Placement and behavior

| Zone | Placement and access |
|---|---|
| Woodland landmark | One v3 landmark on `sakura` at (0.2, 0, 1.7) m, rotated 170°, at scale 1. Broad crown and tall trunk frame the rear of the meadow. |
| Sheltered rest | The fallen log at the south of `sakura` conceals the rest nook without taking it off camera. Its `sakura.s.rest_front` target resolves to the visible mound shoulder near (0.125, 0.25, 3.125) m. Do not reuse v3’s generic trunk-side rest offsets: Blender measured a 0.658 m flare intruding at one side, and the other makes Curlet approach through the log's occupied space. |
| Meadow and flower play | The open shoulder of `path_east` links the north and west meadow to the raised mound and the pond. Put flower groupings off the walking line, with small repeated accents instead of a continuous fringe. `path_east.s.observe` is reachable from the standard spawn. |
| Raised lookout | Use the existing `mound` cap at +0.25 m. Keep the east approach from `log_rest` clear and preserve the solid lip; Curlet must physically gain height to cross. The north edge provides access back toward the meadow. |
| Shore | Use the existing pond and its bank points. Cluster reeds on the far/right shore and keep water, the approach from the west, and nearby dry bank visible. Do not cover the bank with a continuous ring of plants. |

The first rendered pass used three supporting pines and a reed clump on the west bank. From the reverse angle the crowns crowded the landmark and the shore read as a wall of vegetation. With one landmark, independent frame review still found eye-level reeds hiding the pond gesture. The final lower/taller pair moves that mass to the far right, clear of Curlet’s approach and face; compare the [final pond sequence](pond-play-detail.png). This changed placement and planting only, not model proportions or camera framing.

## Evidence and acceptance

- [Matched day, reverse, side and top views](matched-layout.jpg) and [matched golden hour and night](matched-lighting.jpg). The [Studio report](studio.json) records the matched camera, lighting, viewport and creature scale. The garden has **409 reachable cells in one component** (original: 340), no reachable water and 12 valid seams. Curlet and the water read clearly at the standard angle; the reverse capture obscures Curlet at the sampled pose, so it does not establish activity visibility from that angle. Night preserves the silhouette but dims facial detail. Tile seams and stepping stones remain visible.
- [Blender massing preview](tree-massing.jpg): unmodified fidelity mesh with a separate 6 × 6 m scale board, +0.25 m platform, and capsule proxy. Use this for siting, not runtime collision proof.
- [Normal Electron window](desktop-normal.png), [activity close-up](creature-activity.png), and [activity sheet](activity-witnesses.jpg) of frames from the recordings.
- [Continuous daytime desktop recording](desktop-gameplay.mp4): click reaction around 0:03; physical takeoff at 0:07.4 and landing at 0:07.8; autonomous butterfly observation around 0:14; descent to the meadow around 0:20–0:22 and bank play around 0:29–0:33. The three pointer inputs are a poke and two ground clicks near the start; Curlet chooses and executes the subsequent butterfly, pond and exploration activities without pose injection or teleportation.
- [Close-up desktop recording](desktop-close-up.mp4): autonomous walk to the flowers around 0:18, sniffing around 0:21, butterfly tracking around 0:26. [Bedtime recording](desktop-bedtime.mp4): autonomous approach and jump, yawn around 0:08, seated rest beside the log around 0:11, then sleep from around 0:13. The controlled sessions used fixed lighting times and initial energy 0.58 / 0.36 respectively; the behavior system selected and executed its own actions.
- [Native observations](activity-observations.json) cross-check the recordings with runtime state. Curlet’s feet peak at 0.443 m by day and 0.451 m at bedtime, with both jumps landing on `mound:cap` at +0.25 m. No sampled solid intersections or water entry in any of the three sessions. The normal-view daytime center ray picked Curlet in **1,148 of 1,155** samples. This measures center-point visibility only. Each session loaded and wrote an isolated existing-format save, retaining version, progress, unlock sentinel and a valid surface field. No live save was written.
- The [Studio round-trip fixture](studio-round-trip.json) used the real selector and Save flow in a disposable copy. All six layouts survived reload and completed their sampled routes without water entry or penetration. The garden’s spawn-to-bank trial finished grounded within 5 cm of its target; the fixture also rendered the desktop host at 460 × 430.
- Build, typecheck, content validation, format, schemas, Bible and the 64-skill registry checks passed on the existing metric and skills working baseline. This P02 commit does not include unrelated baseline navigation, schema or skill-vendor changes; use that baseline to reproduce the captures and checks. The scoped regression run passed 213 of 214 tests. The existing `hybrid-grove` route to the far side of `hybrid_tree_v1` failed (`tests/hybridPhysics.test.ts:80`, 2.84 m remaining vs. <0.3 m); that test activates a separate, unchanged layout. The garden’s tests passed.

### Desktop performance

Three seconds per layout in the native self-test, matched 460 × 430 px medium / active / clear, Ryzen AI 7 350 machine, Electron 45.7.0. See [original](desktop-original-performance.json) and [garden](desktop-secret-garden-performance.json). This is a short verification on one machine, not a low-spec or long-running benchmark.

| Metric | Original glade | Secret Garden |
|---|---:|---:|
| FPS | 59.80 | 59.83 |
| CPU frame p95 (ms) | 5.37 | 7.37 |
| Mean GPU time (ms) | 2.889 | 8.503 |
| Mean draw calls | 288.33 | 200.33 |
| Mean triangles submitted (including additional passes) | 397,653 | 3,289,720 |
| Electron process memory total (MB) | 725.7 | 1,819.2 |

The live tree preserves the supplied silhouette, **but the scene-triangle and desktop memory gates did not pass** (budgets: 220,000 scene triangles and 450 MB; the original also exceeds both). Do not multiply this live landmark within one desktop habitat or substitute an unverified lower-fidelity build. Art and performance review remain human decisions.
