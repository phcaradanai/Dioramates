# Crown-lobe foliage clouds — rejected for Dioramates production trees

**Registry id:** `crown-lobe-foliage-cloud` · **Status:** `rejected` for production trees (owner-tree reuse policy) · **Category:** vegetation-placement · **Version:**1 · **Updated:**2026-12-16 · **Owner:** lead/R&D.

## Source evidence

`How to make those fluffy trees #gamedev #procedural #treeWishlist Waterfall Dreams on Steam!http.mp4` (V62),26.86 s,720×1280. Contact sheet+frames at5.80,12.31,14.55,19.03,21.26 s; see [P0/P1 analysis](../analyses/2026-12-16-p0-p1-rendering-water.md). Waterfall Dreams trailer/breakdown: colorful lush game scenes with rounded red/yellow/green canopies; studio growth demo starts with low-poly brown trunk and stiff flat leaf cards (caption instead of stiff sticks), then translucent ellipsoid crown lobes hovering, branches reaching into them, then a dense bright-green cloud of many small leaves filling the envelope with soft shading and blob-like shadow. Later side-view grows tiny sprout to leafy tree; close-ups captions EACH TINY LEAF STEALS … OF THE WHOLE CLOUD; end card Waterfall Dreams wishlist on Steam. Confirmed visuals/captions; ellipsoid lobes as structural guides and cloud-level lighting transfer inferred; generator/counts/normals/cost not shown or verified; audio not transcribed.

## Principle

Author soft canopy silhouette as few lobes, populate with many small leaves, shade each from large-scale cloud lighting/occlusion so mass reads fluffy at distance yet detailed up close.

## Why rejected here

Mandatory owner-tree reuse policy (ADR0035, AGENTS.md): the15 owner-supplied tree GLBs are primary assets for all current/future habitats; raw sources stay byte-identical, optimized derivatives only via existing tools; **never generate replacement Sakura trees or redesign owner models**. Dioramates already has tree_v3/v4 runtime recipes, LOD and baked-depth impostors for owner art. This source would mostly motivate generated replacement foliage, conflicts with policy and original art direction, and would add potentially large leaf-card geometry to desktop idle frames. No generator, textures, trees or bush props were created. **Expected benefit under current policy:** none acceptable. **Possible future reuse:** only if owner explicitly requests an original non-tree low foliage prop and approves generated geometry; then isolate prototype, respect scale/cutaway/material presets and validate cost. Until then do not implement. No backlog item.
