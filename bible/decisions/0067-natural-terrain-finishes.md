# ADR 0067: Natural terrain finishes across the habitats

Status: Proposed 2026-12-18 · Pending human art approval.

## Decision

Use two-tone world-space finishes on the existing caps, soil walls, sand banks, stepping stones and rocks. Add low-frequency vertex tint to the already-baked AO at slab bevels and bases. Sample one shared linear, mipmapped texture for color and roughness variation. Walls can also use the texture to suggest compacted layers. Retain the material's normal, existing contact shading, cast shadows, and shared wetness and snow behavior.

The palette keys and texture strengths are authored in the Material Library. The ramp blends with the base color so a Studio material color edit remains visible. Forest Glade uses moss and clover greens, Moonbell Springs uses cool sage and mauve clay, Sakura Retreat uses tea greens and terracotta clay, and Autumn Hollow uses olive, honey and russet. Coral Lagoon, Frostveil Village and Sunbloom Desert build their own tones around shell sand, blue-white snow and ochre sandstone. Reward tile overrides still select their authored material. Each terrain remap follows the tile's habitat in the connected Lab.

Reuse the RGB ground-light bake for turf shade, canopy shade and contact AO. Put a broken shoreline field in its alpha channel. It uses the existing rounded water layout and extends through open stream connections. The ground shader mixes sediment into the land and bank palette over that field. The water, its existing shallow-to-deep shader, and the original silhouette remain in the layout.

The Learning Index and sampled clips supplied the palette relationships, overlapping light values and painterly ground-mass references. The native habitat assets and runtime materials supply the artwork.

## Verification

Compare fixed desktop daylight before and after across the seven registered habitats and the fitted connected world. The harness checks viewport, camera, tile placements, cells, mesh counts and terrain triangle counts. The new shoreline regression covers the open stream join and the unchanged RGB shade channels. One shared texture supplies the surface signal. A cached coarse grid samples shoreline variation during the ground bake, so it adds neither a per-frame noise loop nor a new pass. Keep ambient motion out of geometric comparisons. [Paired captures](../../reports/screenshots/natural-surfaces/comparison.jpg) · [Runtime comparison](../../reports/screenshots/natural-surfaces/comparison.json) · [Open checks](../../docs/production/BACKLOG.md#bl-0050--natural-terrain-finishes-across-registered-habitats) · [Studio candidate](../../candidates/20261218-072845-natural-terrain-finishes/candidate.json).
