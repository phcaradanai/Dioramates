# ADR 0035: Owner tree library is primary; inspect, reuse and optimize before creating vegetation

Status: accepted (owner directive, 2026-12-15).
Date: 2026-12-15

## Context

The project owner designated the **15 owner-supplied tree GLBs in `assets/models_mesh/trees/`** as the primary tree
asset library for all current and future habitats, and made inspection, reuse and optimization mandatory before any
new vegetation asset is created. Sakura tree models already exist; replacement Sakura trees must not be generated with
img2threejs, Blender or any other tool. Raw owner sources must not be redesigned or overwritten. Missing owner assets
must be reported rather than replaced with unauthorized generated trees. The policy must persist for future tasks.

At the start of this task the registry knew the 10 previously tracked raw trees (runtime ids v1–v4, cactus, coconut,
dungeon, grape, hollow, mushroom). Five further owner GLBs were present as untracked owner files in the main working
tree: `tree_crystal_v1.glb`, `tree_frozen_v1.glb`, `tree_molten_v1.glb`, `tree_streampunk_v1.glb`,
`tree_tropiary_v1.glb`. In parallel, a first Sakura asset pass had generated a small `sakura_blossom_tree.glb`; after
the directive it was removed completely (GLB, `.blend`, QA renders, builder function and registry entry).

## Decision

1. **Write the policy into `AGENTS.md`** as a permanent section ("Mandatory Tree Asset Reuse Policy") above the
   production-model policy: inspect all 15, maintain registry/contact sheet, reuse the most appropriate existing tree,
   record the selected asset/source in each habitat configuration, never generate replacement Sakura tree geometry,
   never overwrite raw owners, prefer existing runtime derivatives, derive only when necessary preserving appearance,
   report missing assets instead of inventing trees, and use modeling skills mainly for missing props.
2. **Register all 15 owner trees.** The 5 new raw GLBs were copied byte-identically into the task worktree and
   committed as owner assets. `tools/trees/sources.json` (15), `tools/trees/trees.mjs` (+ crystal, frozen, molten,
   streampunk, tropiary prep parameters), `reports/trees/source-inspection.json`, `integration-table.{json,md}`,
   `owner-tree-library-2026-12-15.{json,tables.md}` were updated. Each new tree has a 120k-triangle runtime derivative
   (`tree_<id>.runtime.glb` + `.motion.json` + `.prep.json`) produced by the unchanged `tools/trees/prep.mjs`; raw
   sources remain 1.48–1.50M triangles, 75–84 MiB, untouched. No raw tree was rescaled.
3. **Five new measured objects** (`hybrid_tree_crystal`, `hybrid_tree_frozen`, `hybrid_tree_molten`,
   `hybrid_tree_streampunk`, `hybrid_tree_tropiary`) follow the existing six measured owner trees: category `tree`,
   height 3.4–3.8 m, root-footprint contact from prep, mesh-only provisional presentation, 12 motion anchors copied
   from upstream motion JSON, thematic habitat metadata only (not rarity/placement), no approval implied.
   `tests/hybrid.test.ts`, `tests/collection-library.test.ts`, Studio catalog/preview and the collection e2e count are
   updated from 10 to 15 owner trees; the four original hybrid trees remain source-faithful `mesh` defaults.
4. **Contact sheet from the real raw models:** `reports/trees/owner-tree-contact-sheet.jpg` (5×3, 2760×2158) shows
   actual read-only Blender Workbench renders of all 15 raw owner GLBs via `tools/trees/render_orig.py` and
   `tools/trees/contact-sheet.mjs`; each cell names identity, object id, registry id, raw stats and runtime status.
   Species/identity, dimensions, materials, geometry complexity and suitable themes are tabulated in
   `reports/trees/OWNER-TREE-LIBRARY-2026-12-15.md`.
5. **Habitat selection is explicit data.** `SceneSchema` gains optional `treeSelection[]` (`object`, `role`, `source`,
   `runtime?`, `representation`, `status`, `note?`). `forest-glade`, `moonbell-springs` and `sakura-retreat` record
   their selected owner assets and sources. Forest keeps `hybrid_tree_v3` (owner `tree_sakura_v1.glb`); Moonbell
   records `whisperwood_pine` (owner `tree_pine _v1.glb`, tree_v4 recipe) and the documented missing-asset placeholder
   `placeholder_moonbell_tree`; Sakura Retreat records the hero `sakura_retreat_tree` (owner Sakura via the existing
   tree_v3 impostor/runtime in `blend` mode) and five accents using `sakura_ornamental_tree`.
6. **Allowed owner-Sakura derivative instead of generated geometry.** `tools/trees/sakura_ornamental.mjs` reads the
   existing owner-derived `tree_v3.runtime.glb` and applies a **uniform root-node scale only** to reach 1.16 m
   (canopy ≈1.27 m, source 3.4 m). Meshes, skin, materials, textures and animation channels are untouched; it writes
   `public/assets/environment/tree-lab/tree_sakura_ornamental.runtime.glb` plus
   `assets/environment/tree-lab/tree_sakura_ornamental.derivative.json` with source/derived SHA-256 and bounds.
   `sakura_ornamental_tree` is category `decor` (a small garden accent, not a canopy tree), has a trunk-only
   collider, petal emission and no anchors. It is placed in five tiles (Pavilion, Lantern Garden, Vermilion Crossing
   ×2, Peaceful Meadow); Zen Garden and Cozy Retreat intentionally use moss/blossom clusters so the raked sand and
   tea-hut roof remain legible.
7. **Missing-asset gaps are reported, not filled with generated trees.** No dedicated owner Moonbell tree exists among
   the 15; `placeholder_moonbell_tree` remains provisional and Moonbell is not otherwise touched. The report also
   flags habitats without a dedicated matching owner tree (jungle, pirate-ship, wild-west, moon) and unused owner
   reference art with no raw GLB (Joshua Tree, Acacia, Banyan, concept board).

## Consequences

- Sakura Retreat contains **zero generated tree geometry**; all tree visuals come from the owner Sakura model or its
  uniform-scale derivative. Low blossom clusters and moss mounds are ground flora/props, not tree substitutes.
- Owner raw library grows from 10 to 15 tracked models; the five new raw files are local Git objects and excluded from
  the lightweight publication like the existing raw trees; runtime derivatives >10 MiB are local-only/restored by
  `assets:restore`; the new small runtime derivative is likewise restored (not published) because it exceeds 10 MiB.
- Per-habitat tree choices are now reviewable in scene JSON instead of living only in reports; `treeSelection` is
  optional for older/parked content. The validator's tree-height rule still applies to category `tree`; the accent
  derivative is honestly typed `decor`.
- The contact sheet and reports are local evidence under `reports/trees/` (the sheet is 0.98 MB; include/exclude per
  publishing policy); the raw render set (75 PNGs) stays in local recovery.

## Related

- `AGENTS.md` Mandatory Tree Asset Reuse Policy; ADR 0027; ADR 0034; `docs/consolidation/2026-12-15-sakura-and-learning.md`;
  `reports/trees/OWNER-TREE-LIBRARY-2026-12-15.md`; `tools/trees/sakura_ornamental.mjs`.
