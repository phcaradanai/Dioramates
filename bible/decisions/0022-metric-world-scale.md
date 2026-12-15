# ADR 0022: The world is metric, and no creature stands taller than 100 cm

Status: accepted
Date: 2026-12-11

## Context

Nothing in Milestones 01 and 02 said how big anything is. The numbers that fell out of the build (measured by
`reports/m03-baseline-scale-audit.json` at commit `05a2951`):

- the creature's root was scaled 1.2 "so it reads at desktop-corner size" and measured **1.42 m at rest, 1.50 m walking
  and 2.47 m at the top of a startle** (curl and bud included; `measureCreature` run at scale 1.2, the audit's quick measure
  of the idle pose was 1.44 m), far above the 1 m ceiling the Milestone 03 brief sets;
- the tallest tree was **2.3 m**, the pine 1.6 m: a walking creature (1.50 m) was nearly as tall as the pine, so nothing in
  the diorama read as large, and no creature-to-tree ratio could be stated;
- a tile is 2 u across but a bush was 0.45 u, a mushroom 0.26 u and a rock 0.34 u, so the units were a mix of "design
  size" and "something that looked right";
- every distance in code (walking speed, behaviour ranges, grass push, camera margin, cloud height, footprints) had been
  tuned against that mix.

Milestone 03 adds rain, puddles, footprints, snow depth and leaf piles. Each of those needs one honest answer to "how
big is this?" (a puddle, a footprint, a flake, the creature that makes the footprint), so the scale has to be fixed
first.

## Decision

1. **1 world unit is 1 metre**, a proposed calibration standard. The unit and the tile (2 m) are kept; the content is
   converted once. `standards.scale.metersPerUnit` records it; every metric check multiplies by it, so a later change of
   unit is one number and not a hunt.
2. **Objects carry a metric `scale`** (`ObjectDef.scale`, default 1): design size to metres. `resolveSlots` multiplies it
   into the placement scale that every consumer already reads (geometry, footprint, anchors, particles, scatter
   avoidance, camera fit), so no consumer changed. Heights are then `height × scale`: round tree 3.6 m, pine 4.0 m,
   bush 0.7 m, rock cluster 0.5 m, log 0.6 m, mushroom 0.2 m, flower 0.4 m, reeds 1.2 m (generated table in chapter 12).
3. **The creature is capped at 100 cm** standing or resting, permanent features (curl, bud, leaf) included, and a
   creature never exceeds the 175 cm human even in a leap. `creature.scale` went from 1.2 to **0.72** (idle 85 cm, walk
   90 cm, startle 148 cm), measured from the built rig: `measureCreature` poses every clip and takes vertex-exact bounds
   of every solid mesh (`CurletRig.solidBounds`, which excludes the contact blob and the night halo). 0.8 was tried
   first and measured 100.3 cm in the walk clip, so it was rejected: a limit with no margin fails on the next curl tweak.
4. **Rarity, variants, finishes and placements never change a creature's size.** `standards.scale.creature.
   sizeFollowsRarity` must stay false and a test measures every variant.
5. **The standard is content and the checks are code.** `standards.scale` holds the unit, the calibration human (175 cm,
   shoulders 46 cm, eyes 163 cm), the creature limits, the tree-to-creature ratio (3×) and a real-world height range per
   object category. `scaleIssues` (`src/core/scale.ts`, pure) checks declared and placed objects; with a measurement it
   also checks the creature. `npm run validate`, the tests and the Studio all run it.
6. **Everything tuned against the old size was brought along** with the creature (×0.6): walking speed 0.9 → 0.54 m/s,
   contact radius, behaviour distances (watch a butterfly 0.5 → 0.3 m, answer a call 0.35 → 0.21 m, inspect a leaf
   0.3 → 0.18 m), emote size, grass push radius; the cloud layer went from 3.6 to 9 m (above a real tree). The camera no
   longer adds a hard-coded `+1.6` margin: it fits the real extent of every prop and aims at the creature's body centre.
7. **Navigation resolves finer than the surface.** The surface grid stays 4 × 4 per tile (surface type, scatter, the
   coming surface state), but paths and blocking run on 2 × 2 sub-cells (0.25 m, `standards.tile.navSubdivision`), and a
   solid blocks a cell when the cell centre is within its footprint plus `navClearance` (0.2 m). A footprint is the
   solid part (a trunk, not a crown). A walkable pocket smaller than one surface cell is sealed so nothing spawns or
   paths into a dead end. Two scene props that stood at the edge with their observation anchors facing outward were
   turned inward (`rot` on the fill); that is scene content, not a code rule.
8. **The creature reads through the camera, not through its size.** `environment.camera.framings` (zoom, follow) are
   content shared by the Studio and the desktop; the desktop starts on the `creature` follow framing (zoom 2.6, about
   85 px tall in the 460 × 430 window against 34 px for the whole diorama) and `desktop.camera.revision` drops a framing
   saved under the old default once, so nobody keeps the tiny old view by accident.
9. **A creature behind a crown stays visible through a cutaway, not through size.** With trees 3 to 4 m tall and a
   creature under 1 m, a crown hides the creature in about a quarter of the walkable cells from the default camera
   (102 of 393 by a bounding-sphere test; with the cutaway off the creature disappears completely, see
   `reports/screenshots/m03-after-cutaway-off.png` against `m03-after-cutaway-on.png`). Materials flagged `cutaway`
   (the nine leaf and the two pine materials, nothing else) discard fragments of a 4 × 4 Bayer dither inside a soft cylinder
   around the line of sight to the creature (`environment.camera.cutaway`: radius 0.85 m, softness 0.45, fade-in distance
   0.8 m); the shared world shader does it, so the Studio and the desktop window behave alike, and the program cache key moved
   to `pb-world-v4`. Shadow maps and the AO G-buffer still draw the whole crown (measured: AO changes the creature inside
   the hole by 0.1 % of full scale, against 3 % on a plain crown), so lighting stays consistent. The validator warns when the
   clear core of the hole is smaller than half the creature. Cost on the GPU timer is not yet measured (the embedded browser has
   no timer; frame time shows no difference at about 8 ms): it is part of the Milestone 03 performance runs.
10. **Scale Reference Mode** (Studio only) draws the metric ground grid, a ruler with the creature limit, the human, and
   bounding dimensions in centimetres, and the **World scale** card shows the measured height, a lineup of every object
   beside the human with its category range, and every issue. It lives in the viewport's tools group, so it never reaches
   the desktop or a clean capture.

## Alternatives considered

- **Shrink the world** (a 1 m tile, 0.5 m trees): breaks the tile standard (cells, seams, thickness, bevels, every
  footprint), the saved scene and every number in Bibles 04 to 10, and the creature would still be too big.
- **Keep the creature large and scale the trees up to match**: a 1.2 m creature violates the brief's ceiling, and
  8 m trees do not fit a desktop window.
- **A runtime scale conversion layer** (assets in design units, converted at load): hides the problem. Two units in one
  codebase is how the old numbers happened.
- **Enlarge the creature or the window for visibility**: ruled out by the brief; framing and silhouette do that job.

## Consequences

- The creature is about 40 % smaller on screen at the same camera, and the whole-diorama framing shows it at 34 px. The
  desktop default follows it closely instead; the wide framings stay one double click away. Whether that feels right is
  a human call and nothing is approved.
- Navigation has four times the cells (about 400 walkable cells for the 3 × 3 scene), still tiny for A*; the cost is
  measured in the performance milestone work.
- Only one species exists, so `measureCreature` measures `creature.species`. A second species must be measured the same
  way (the function takes the species and variant) before it ships.
- Action clips are reported, not limited: a startle reaches 148 cm. The brief limits normal standing and resting
  height, and the peak rule keeps a leap under the human.
- Remaining sizes tuned for the old world that are still hard-coded in renderers (the GTAO radius, particle sprite
  sizes, scatter blade sizes) were reviewed against the new proportions in the Studio and are listed in the Milestone 03
  progress record, not silently changed.
