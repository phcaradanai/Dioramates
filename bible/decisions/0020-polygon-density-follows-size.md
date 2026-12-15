# ADR 0020: Polygon density follows on-screen size

Status: accepted (the numbers are measured; whether the result looks right is still a human review, nothing here is approved)
Date: 2026-12-11

## Context

The first Milestone 02 desktop self-tests looked slower than the Milestone 01 baseline, and a first GPU-timer A/B put
Milestone 02 at **+14 % / +47 % / +60 %** GPU time (low / medium / high tier) with 13 to 17 % more triangles. That number
did not survive a later, cleaner set of runs (ADR 0019: without the diet Milestone 02 is 6 to 10 % *below* Milestone 01),
so it is not the argument for this change. The argument is the scene census and the in-page measurement below. The census
(`world.diagnostics()`, Studio → Performance → Scene diagnostics) said where the triangles were:

1. **Every sphere part was built at the global 28 x 18 segments (952 triangles), whatever its size.** A 2 cm flower petal
   cost what a 70 cm tree crown costs. One flower patch was 32 392 triangles (25 petals, 5 centres, stems); seven of them
   were 227 000, drawn twice (main pass and shadow pass) at a size of two to four pixels on the desktop. A lily-pad object
   was 7 000, a mushroom cluster 13 400.
2. **The instanced ground scatter** (grass tufts, flower heads, pebbles) was 450 000 triangles at the high tier: a tuft is
   four blades of 12 x 8 segments (672 triangles) for a blade that is two pixels wide.
3. The scatter was also drawn into the Studio's AO pre-pass, where it cannot occlude anything.

## Decision

- **`standards.geometry.tessellation { enabled, fullAt, floor }`** scales the segment counts of every part by its size:
  `sqrt(extent / fullAt)`, clamped to `[floor, 1]`, where `extent` is the part's largest half-extent. `sqrt` because the
  visible curvature error of a polygonal circle falls with the square of the segment count, so the count that hides it
  grows with the square root of the radius. A part of 0.3 u or more keeps the full counts, so crowns, the creature's body
  and the tile caps are untouched. The builders keep their own floors (8 x 6 on a sphere, 8 around a lathe).
  The block is `.default({ enabled: false, ... })` in the schema: older content keeps the Milestone 01 segment counts (`tessellationScale` is 1 when the standard is off or absent; tested).
- **`tiles.scatter.detail { grassBlade, petal, pebble }`** is the segment budget of the instanced scatter, in content.
  Shipped values: blade 8 x 4, petal 8 x 6, pebble 8 x 6 (Milestone 01: 12 x 8, 10 x 6, 10 x 7).
- The ground scatter is flagged out of the AO G-buffer (`setAoRole(mesh, 'skip')`, ADR 0014). It is a Studio-only gain:
  the transparent desktop window never runs AO.
- Rule for new parts: segments come from the part's size. Never raise the global count to fix one silhouette; give that
  part a larger size or its own `seg` multiplier.

## Consequences

Measured in one page, alternating the variants A B C D D C B A ... (6 cycles, sim paused, GPU timer on `world.render()`,
1.5 s warm-up discarded, 3.5 s sampled, medians; `reports/m02/gpu-diet-ab.json`):

| | medium GPU ms | high GPU ms | medium triangles (all passes) | high triangles |
|---|---|---|---|---|
| Milestone 02 before the diet | 4.56 | 5.94 | 1 182 k | 2 034 k |
| tessellation off only | 4.18 | 5.69 | 913 k | 1 722 k |
| scatter detail of Milestone 01 only | 3.71 | 5.20 | 649 k | 967 k |
| **shipped (both on)** | **3.37** | **4.85** | **379 k** | **656 k** |

- Triangles per frame fall by **68 %** at both tiers; GPU time by **26 % (medium) and 18 % (high)**. Draw calls are
  unchanged (299 vs 301).
- The same switch in the real desktop window (ADR 0019, set 2: three builds alternated, three rounds, active phase): the
  shipped build against itself with the diet off is **-39 % / -28 % / -21 % / -29 % GPU time** at eco / low / medium /
  high and -67 % to -68 % triangles (`reports/m02/ab/tri-*.json`).
- **GPU time is not proportional to triangles**: 3.1 times fewer triangles bought a quarter less GPU time. What is left
  is fragment, shadow-map and overdraw work, which is where any further gain has to come from (ADR 0019 lists it).
- The look is unchanged at the cameras the game uses. One frozen 1280 x 800 frame of the hero camera, before and after (the
  creature and the ambient life hidden so that nothing else moves): mean absolute pixel difference 0.35 of 255 (mean of the
  three channels); 0.53 % of the pixels differ by more than 16 and 0.23 % by more than 48 (largest channel difference),
  mostly blade tips and petal rims. `reports/screenshots/m02-after-diet-scene.png` shows before, after and the difference
  times 8. The same frame counts 848 k triangles in the main pass and 383 k in the shadow pass before, 270 k and 116 k after.
- **Seen from much closer it shows.** In the close-ups (`reports/screenshots/m02-after-diet-closeups.png`: flowers, lily pads
  and mushrooms 1.0 to 1.35 u from the camera, while the hero camera frames the whole 3 x 3 diorama) the lean petals and
  the mushroom-cap rims are visibly more faceted. The desktop and hero cameras never come that close, but a zoom or a
  screenshot mode would: give such a part a `seg` multiplier or raise `fullAt` for it rather than the global counts.
  Whether the trade is acceptable is a human judgement in the Review panel.
- Per object (default variant, triangles): flower patch 32 392 -> 5 016, lily pads 7 000 -> 1 228, mushrooms 13 408 ->
  2 944, rocks 3 808 -> 2 470, bush 2 856 -> 2 268, tree 6 104 -> 5 984, pine 2 928 -> 2 832.
- Tests: `tests/tessellation.test.ts` (scale law, floors, shipped content, old content parses to "off"), the scatter
  density tests in `tests/meadow.test.ts` and the AO role test in `tests/ao.test.ts`.

## Not decided here

The `performance.budgets.sceneTriangles` budget is **220 000** and was written in Milestone 01 before anything was
measured. Counting every pass the scene now submits 379 k at the medium tier (main pass 260 k, shadow pass 122 k): about
3 times fewer than before the diet and still 1.7 times over the number. The budget was not moved to match the result.
Because GPU time, not triangle count, is what the machine pays, a human should decide whether to re-baseline it per pass
or replace it by a GPU-millisecond budget. The Studio keeps showing it red until then.
