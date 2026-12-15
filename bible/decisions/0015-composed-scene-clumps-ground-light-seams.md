# ADR 0015: The scene is composed by data: clumps, one baked ground light, closed seams

Status: accepted
Date: 2026-12-11

## Context

The Milestone 01 diorama read as a tidy scatter: grass and flowers were placed uniformly, every prop had its own
blob-shadow mesh (one draw call each), and at a low camera angle you could look through a slit between two tile bodies
(the tile standard insets each body so a tile can be dragged and rearranged).

## Decision

- **Vegetation is placed in clumps and drifts** (`tiles.scatter.clumping`, `src/core/meadow.ts`): a low-frequency
  density field decides where the meadow is thick, a jittered grid decides where individual tufts go inside it, and
  flowers follow the same field with their own bias. Same seed, same layout; changing the layout changes the field,
  not a hand-placed list. Uniform scatter stays available (`clumping.enabled: false`).
- **One baked ground texture replaces the per-prop blobs** (`tiles.ground`, `src/core/ground.ts`,
  `src/render/groundTex.ts`): contact pools under every prop, bigger canopy pools under tall ones, and a slow turf tint,
  rasterised once into a small world-space RGBA8 texture that ground materials multiply into their albedo
  (`materials.<id>.groundBake`). The sun still casts real shadows through the shadow map; the bake is the soft part.
- **Neighbouring tiles get a seam** (`buildSeams` in `src/render/terrain.ts`): one merged box per neighbouring pair that
  fills the see-through slit between inset bodies. The tile standard (inset, connections, nav) is unchanged, so tiles
  stay interchangeable.
- The scene (`scenes/forest-glade.json` v2) gained a stone cluster at the pond's slot `se`; nothing else about its slots
  changed. The stone costs one walkable cell (100 → 99) and adds two anchors (42 → 44 points of interest, 30 → 31 walk-to
  points). Computed per id against Milestone 01, no point of interest was removed, moved or cut off, and there is still one
  navigation component (`reports/m02/nav-compare-m01-vs-m02.json`; validator: `navComponents=1`, `pois=44`,
  `reachablePois=31`, `variantSwaps=19`).

## Consequences

- Every new field is optional or defaulted, so older tiles and materials still parse (tested).
- A prop that moves at run time does not move its pool until the next re-bake (the Studio re-bakes in about 0.1 s).
- The triangle count rose about 15 % (clumped grass); the per-tier measurement is in `reports/m02/perf-comparison.md`.
- Observed, not changed: the creature is built with a body width of 0.84 and scaled by `creature.scale` (1.2), so its
  width in the world is about 1.0 while `standards.proportions.creatureBodyWidth` (0.8) describes the unscaled model.
  Checks that compare against that standard should use the world width; this ADR records the discrepancy.
