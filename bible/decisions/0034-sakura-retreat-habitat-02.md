# ADR 0034: Sakura Retreat (Habitat 02) — modular pastel Japanese garden on the shared runtime

Status: accepted (technical); artistic direction provisional pending owner review.
Date: 2026-12-15

## Context

The owner asked for a second fully playable habitat, **Habitat 02 — Sakura Retreat**, built to the supplied
pastel Japanese garden concept (nine modular tiles: Sakura Grove, Bamboo Spring, Sakura Pavilion, Lantern Garden,
Vermilion Crossing, Peaceful Meadow, Zen Garden, Koi Pond, Cozy Retreat). The request explicitly authorized
procedural authoring of the **missing props and materials** while requiring reuse of existing terrain bases,
dimensions, pivots, connections, physics, navigation, world scale, water and owner-supplied Sakura trees. It also
continued the skill-admission and technique-learning work. Moonbell Springs was out of scope.

The existing architecture already supports registered scenes (`HABITAT_SCENES`), the 3×3 modular tile contract
(`meadow`, `spring_source`, `stream_straight`, `pond_inlet`), a shared water shader, shared weather/surface memory,
and owner-tree runtime/impostor derivatives. The concept's water chain (A2 spring → B2 bridge stream → C2 koi pond)
matches the validated Moonbell water chain; a closed `pond` cannot feed a `stream_straight` without new tile logic.

## Decision

1. **Register `sakura-retreat` as the third runtime scene / Habitat 02**, not as a 19th collection-gacha habitat.
   `content/scenes/sakura-retreat.json` holds exactly nine tiles with the concept's nine ids in row-major order. The
   validator-enforced 18-theme `collection.habitats` catalog and all existing saves/tile rewards are untouched.
2. **Reuse terrain, water, physics, navigation and environment unchanged.** Tile types are
   `meadow ×6`, `spring_source`, `stream_straight`, `pond_inlet`; all 12 seams connect; rotations are verified for the
   three water types. No renderer, physics, navigation or environment migration is introduced and no per-scene
   lighting/water override exists. Nine distinct tile IDs are globally new and independently valid.
3. **Author the missing props as reusable designer-toy GLBs** with two Blender 5.3 headless builders:
   `tools/assets/build_sakura_retreat_props.py` (pavilion, bamboo spring, bamboo cluster, stone lantern, vermilion
   bridge, koi/lily pond life, blossom cluster, moss mound, garden boulder pair) and
   `tools/assets/build_sakura_landmarks.py` (zen sand garden, cozy tea hut). Eleven GLBs live under
   `public/assets/environment/sakura/` (all < 1.4 MiB, total ≈ 4.6 MiB; authored `.blend` sources are local-only under
   `assets/environment/sakura/`). The vermilion bridge reuses the honey-oak bridge's exact walkable deck contract
   (1.36 m span, 0.84 m clear deck, 0.025→0.125 m arch, rail height 0.36 m).
4. **Add only missing materials/colours** (17 palette colours, 18 materials: vermilion/coral/slate/plaster/bamboo/stone/
   sand/koi/basin-water family) with OKLCH audit 0 outliers. New outdoor architectural, stone, bamboo and sand
   materials opt into the shared `snowCatch` surface system; `lantern_globe` supplies warm emissive paper.
5. **Respect the Mandatory Tree Asset Reuse Policy (ADR 0035).** No Sakura tree geometry is generated. The hero tree
   is `sakura_retreat_tree`, an alias of owner `tree_sakura_v1.glb` displayed through the existing tree_v3
   impostor/runtime (`blend`); five small accents use `sakura_ornamental_tree`, a uniform-scale (1.16 m) derivative of
   the owner `tree_v3.runtime.glb` made by `tools/trees/sakura_ornamental.mjs` (meshes/materials/textures/skin
   untouched). A generated `sakura_blossom_tree` from the first asset pass was removed after the owner directive.
   Scene `treeSelection` records the selected objects, owner sources and representation.
6. **Keep the habitat provisional.** Technical validation, QA sheets, Studio/Desktop captures and interchange checks
   are not human approval. No candidate is added to `approved/`; no art status becomes `approved`.
7. **Fix only what the scene needs.** No changes to Moonbell, the 18-theme catalog, economy, progression or quests.
   The pre-existing Studio `takeDisk`/HMR scene-reset bug is recorded as a known separate issue unless a minimal fix
   is validated; it is not silently bundled here.

## Consequences

- Sakura Retreat is selectable in Studio and Electron and is exercised by `tests/sakuraRetreat.test.ts` (nine tiles,
  validation with zero scene/nav/palette/scale warnings, water continuity, bridge dry/arched route with a real
  creature, water rejection at the koi pond, GLB loading, owner-tree representation invariants).
- The shared water/weather/surface systems now visibly serve a second habitat; the scene inherits rain/snow/wind,
  petal debris and day/night for free. New materials opt into snow accumulation.
- New assets add load: the Studio scene reports ~5.1M triangles before the ornamental-tree reduction (final measured
  numbers in `reports/sakura-retreat/`). Performance evidence and budgets are recorded separately; low tiers may
  reduce ornamental/tree detail later through the existing adaptive quality system rather than new art geometry.
- Local-only assets grow: raw owner trees + runtime derivatives + Sakura `.blend` sources remain outside the
  lightweight GitHub snapshot via `publishing/asset-manifest.json`; small runtime GLBs and markdown reports publish.

## Related

- ADR 0027 (owner-supplied production models), ADR 0028/0030 (hybrid 2.5D/source fidelity), ADR 0035 (tree reuse),
  ADR 0036 (continuous learning + admission gate), `docs/consolidation/2026-12-15-sakura-and-learning.md`,
  `reports/sakura-retreat/`.
