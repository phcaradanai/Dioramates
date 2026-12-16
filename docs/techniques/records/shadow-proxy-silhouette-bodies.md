# Shadow-proxy silhouette bodies for flat sprites

**Registry id:** `shadow-proxy-silhouette-bodies` · **Status:** `studied` (backlog only, no prototype) · **Category:** lighting-shadows-ao · **Version:**1 · **Updated:**2026-12-16 · **Owner:** lead/R&D.

## Source evidence

`A sprite has no height, so NOSTRA gives every object an invisible body and casts its shadow from.mp4` (V54),60.82 s,720×1280. Contact sheet+frames at7.60,22.81,27.88,32.94,38.01,40.70 s; see [P0/P1 analysis](../analyses/2026-12-16-p0-p1-rendering-water.md). Illustrated top-down game shows shaped directional tree/building/character shadows. Video describes shadow proxies: flat picture gets an invisible body/depth representation. At22.81 s debug timber house graphic blue→magenta with captions FRONT331 ROOF+0.5/ROW DEPTH141;2,335 bodies in data/NeoShadowBody.json; entry Buildings/house_timber_01 [472,331,0.5,141]. At38.01 s code excerpt `NeoEngine_ShadowsHD2D.js`: `bodyZ(hb,H,k,r)` returns `hb-r` or `H+k*(hb-H-r)`. Confirmed visuals/labels/code text; proxy-depth shadow mechanism inferred; full engine/cost not verified; audio not transcribed. No code/data copied.

## Principle

Decouple shadow-casting geometry from detailed visible art: an invisible low-cost depth/silhouette proxy casts shaped shadows under directional light; visible sprite stays flat. Useful for HD-2D/pixel/hybrid billboard scenes.

## Dioramates applicability

Dioramates already renders true 3D owner GLB props, terrain and creatures into a real Three.js directional shadow map; no flat-sprite deficit. Closest existing: `baked-depth-impostor` and adaptive shadow culling. Live baseline: four-habitat High overview **disables prop shadows** (`shadowsAllowed:false`, `shadowCasters0`) and costs3.06M prop triangles/892 calls; proxies cannot reduce those visible draws or add value where shadows off. Solo Autumn Hollow High does draw prop shadows (447k shadow prop triangles approx equal to visible prop triangles) but visible prop geometry is still the dominant cost. **Expected benefit:** future only — if flat impostors become primary visible assets that should cast shaped shadows, or if shadow-pass cost is shown material on lower tiers. **Risks:** manual/auto proxy authoring for189 props, silhouette mismatch/holes, self-shadow acne, asset overhead, art drift. **Compatibility:** Three.js shadow casters could render invisible proxies; no engine migration needed, but no Dioramates proof yet. **Gate:** art-approved proxies and isolated A/B against real shadow map; do not auto-generate owner asset derivatives without approval. **Required skills if explored:** threejs-visual-validation, threejs-materials. No prototype now.
