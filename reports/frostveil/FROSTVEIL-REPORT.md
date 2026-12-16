# H05 Frostveil Village — production record and evidence

**Status: provisional technical candidate, integrated locally only. No human art approval and no public push.** Evidence collected 2026-12-16 (Asia/Bangkok); raw measurements live beside this report under reports/frostveil/. This record separates what actually ran from what remains unproven.

## 1. What the player receives

Frostveil is a sixth registered habitat, nine independently reusable tiles in a complete 3 × 3 scene. It is a snowy alpine village, not a white recolouring: the intended silhouette is a **raised three-tile winter ridge for the crystal cliff and drooping frozen growth, low warm cottage/plaza life below, and an icy pond, active hearth and igloo at the front**.

| Tile | Role | What is actually there |
|---|---|---|
| A1 Frost Grove | winter grove | Two instances of the owner-supplied layered evergreen pine on the far-left backdrop, berry tufts, snow-capped slate rocks, a small drift. |
| A2 Crystal Cliff | hero geology, level +1 | Authored tiered rounded lavender-stone cliff with thick snow pillows and integrated aqua/blue/lilac crystal spires; berry and snow accents on the terrace. |
| A3 Frozen Willow | owner hero, level +1 | Owner Frozen Crystal Weeping Willow at the right edge, ringed by frosted berry tufts, snow-capped rocks and aquamarine/lilac crystals. |
| B1 Alpine Cottage | warm landmark | Original cream-plaster/timber gabled cottage under heavy snow, snow-capped chimney, warm glowing mullioned windows and arched timber door, wall lantern, holly/berry garland, tiny log stack; path stones and flanking winterberry shrubs. |
| B2 Snow Plaza | open gathering area | Generous open snow with a meander of lavender-grey flat stone pavers, two rounded timber lantern posts with visible amber panes, and a snow-roofed timber gateway with gold sun motif. Resident Mallow spawns here. |
| B3 Snowy Slope | playable raised snow hill, level +1 | Soft drifts sculpt the level-one terrace; an original wooden sled with curled runners, slats and rope sits centre, with a third snow mound and berry accent. |
| C1 Frost Lake | frozen water landmark | The shared closed rounded pond footprint now renders as opaque pastel aqua ceramic ice with frost streaks/cracks; snow-capped rocks and crystal groups sit on the snow bank. Water remains blocked. |
| C2 Warm Hearth | cozy rest focal point | Authored stone ring/crossed logs/warm coals plus runtime layered orange-gold-red flames, rising embers, subtle smoke puffs and soft point light. Three snow-pillowed timber benches surround it; warm lantern and berry tuft behind. |
| C3 Igloo Retreat | warm shelter | Original rounded igloo built from overlapping plump snow blocks, thick rolled snow arch, amber interior and golden cushion, blue paw emblem above the mouth, ceramic bone bowl; snowy slate rocks, berry tuft, drift and paw trail stones. |

### Art direction and honest visual review

Matte designer-toy pastel: snow white/icy blue/lavender masonry, muted evergreen and slate, warm timber, soft amber emissive windows and fire, restrained coral berries. Palette additions: **+22 OKLCH-checked frost colours (196→218)** and **+19 materials (118→137)**. The first actual Studio render drove a deliberate redesign: planned additional pines on Snowy Slope and Igloo Retreat, plus a left-shifted willow, made a huge green foreground mass hiding the cliff/slope/igloo. Final placement keeps only **two pines in Frost Grove's far-left backdrop**, moves the willow to Frozen Willow's right edge (yaw180), and replaces hidden accents with drifts/rocks. Earlier in-progress screenshots are not final evidence.

Final day render reads as an alpine village: lavender willow on a blue-shadow slope, warm amber cottage, orange hearth, pale aqua lake, rounded white igloo. Close-ups show roof snow, berries, pavers, warm mullions and actual snow-dusted owner pine lobes. **Limits are real:** procedural geometry is chunkier than the painted concept; the igloo reads as piled rounded snow blocks rather than precision-cut masonry; the crystal cliff is mainly a rounded snowy boulder stack with the dominant blue spire and only some smaller crystals visible behind the large pine; the grove reads closer to one generous canopy than a multi-tree forest because the owner pine is huge at the policy scale floor and more trees would hide landmarks. These are provisional decisions for owner review, not human approval.

### Reused owner trees — zero generated replacement trees

- **frost_alpine_pine** is a new H05 *display registration only*, pointing at the unchanged existing runtime **public/assets/environment/tree-lab/tree_v4.runtime.glb** from owner source assets/models_mesh/trees/tree_pine _v1.glb. No model parts, no generated geometry, no legacy autumn leaf emitter. Two uniform-scale instances: Frost Grove nw rot−8 scale.96 (3.46 m placed), w rot18 scale.85 (3.06 m), both inside the3.1–4.0 m tree band. PB_WEATHER materials on the untouched owner mesh receive the shared snow mantle; actual Studio renders show white snow along branch tips/lobes.
- **hybrid_tree_frozen** is the existing registered owner Frozen Crystal Weeping Willow using unchanged **tree_frozen.runtime.glb** from tree_frozen_v1.glb. One instance on raised Frozen Willow e rot180 scale.88 (placed height3.256 m above the+.25 m terrace). Blue-lilac frosted fronds are already the owner's identity; no ribbons, colours or geometry regenerated.
- Raw owner GLBs, runtime derivatives and approved/ were not touched. Records: scene treeSelection[], reports/frostveil/SKILL-AND-TECHNIQUE-TRACE.md.

## 2. Shared-runtime additions — opt-in, one PocketWorld

| Feature | Change | Backward compatibility / cost |
|---|---|---|
| Opening snow | Optional SceneAtmosphere.weatherStart {mode,intensity} applied by applyWeatherStart through existing Weather.setPreview after defaultSeason. H05 opens winter,15.8 h,snow.5. | Omitted scenes stay on shared cycle; explicit Studio/Desktop previews override. Reuses existing varied-size/speed snow density320/snowSpeed.9 pool. No snow engine duplicated. |
| Frozen lake | Optional water.frozen; opaque standard material cache key pb-ice-v1 with procedural pale rim/deep aqua/milky variation/streaks/sparse cracks/gentle glint; no textures/passes/targets. | Defaults false/liquid pb-water-v5 unchanged. Blocked water never becomes a deck; no fish lanes/ripples/debris on ice. |
| Hearth | Optional ObjectDef.hearth bounded intensity/radius/height/flames/embers/smoke; new src/render/hearth.ts HearthField with vertex-coloured flames, instanced embers/smoke and one shadowless PointLight. | Omitted → no allocation. H05 unit ≈920 tris,3 instanced draw calls+one light. Quality thins embers/smoke; flame/light identity kept at Low. Shared wind/night drive drift/warmth. Hidden in silhouette groups, in diagnostics/disposal. |
| Snow / owner foliage | Existing PB_WEATHER and accumulation reused. H05 materials opt into snowCatch; new snow terrain profile +140 initial dry-cell seeds at.68. | No new snow persistence. Existing H04 sand/liquid tests green. |

Key files: src/core/weather.ts, src/core/schema.ts, src/world/world.ts, src/render/terrain.ts, src/render/water.ts, src/render/hearth.ts. Decision record: bible/decisions/0042-frostveil-village-winter-runtime.md.

## 3. Authored winter prop kit — original, measured, provisional

**13 new runtime GLBs:116,300 triangles,58,870 vertices,3,701,116 bytes (3.530 MiB)** plus13 editable Blender sources and self-measured build report. Ground-centred pivots, authored front runtime+Z, POSITION/NORMAL/TEXCOORD_0/COLOR_0 and registered material slots verified. Regenerate: blender.exe -b --factory-startup --python tools/assets/build_frostveil_props.py.

| Asset | Tris | GLB bytes | Delivered bounds X×Y×Z m | Role |
|---|---:|---:|---|---|
| frost_snow_mound | 1,444 | 46,452 | .666×.435×.269 | passable reusable soft drift |
| frost_snow_pavers | 1,840 | 60,600 | .644×.366×.065 | passable snow-dusted stone trail |
| frost_snowcap_rocks | 3,328 | 102,012 | .637×.445×.364 | solid snow-capped slate boulders |
| frost_berry_tuft | 5,648 | 179,900 | .353×.281×.189 | passable frosted evergreen-berry accent |
| frost_crystal_cluster | 1,960 | 78,884 | .493×.399×.476 | passable soft bevelled aqua/blue/lilac crystals |
| frost_wooden_sled | 6,932 | 197,956 | .597×.250×.187 | passable curled-runner sled |
| frost_bench | 3,544 | 116,940 | .683×.307×.395 | solid snow-pillowed timber bench |
| frost_hearth_base | 2,520 | 97,624 | .555×.543×.147 | solid stone/log ring; runtime supplies fire |
| frost_lantern_post | 3,852 | 141,296 | .414×.215×.759 | solid open-frame lantern, exposed warm panes |
| frost_plaza_gateway | 7,572 | 253,012 | .784×.275×.815 | passable-through snow-roofed timber gateway |
| frost_crystal_cliff | 7,744 | 257,000 | 1.133×.794×1.118 | solid tiered snowy rocks + ice crystals |
| frost_alpine_cottage | 21,008 | 697,704 | 1.194×.942×1.165 | solid warm gabled alpine cottage |
| frost_igloo_retreat | 48,908 | 1,468,832 | 1.185×1.033×.888 | solid rounded snow-block igloo |

Visual QA found the original lantern's dark frame panels occluding all warm glass. Builder corrected to thin corner posts/mullions, regenerated, re-measured, re-imported and re-captured. Final evidence shows amber lantern panes. Interchange: **13/13 PASS,0 errors**, triangle counts exact to authored report and bounds consistent. Independent modeler draft did not land; final assets are lead's tested builder adapted from the proven H04 bpy template. No separate registered multi-angle Blender QA sheet was run for this fallback; render inspection was real Studio.

## 4. Verification actually run

### Tests, validation, typecheck

- tests/frostveil.test.ts (6 tests) exercises real physical/nav fixtures and tick-driven agent: green.
- tests/frostveilRuntime.test.ts (12 tests) plus shared water/surface/marine/precipitation: engineer run65 passed. Lead integrated targeted run **6 files/71 tests passed**, including H04 coral regression. Final full gates recorded in integration doc.
- Validator **0 errors,40 warnings**. 38 are inherited pre-existing/H04 notices. Only2 H05 notices are unchanged owner willow inherited leaf-fall_0 and snow-cap_0 anchors inside its own collider zone at the right-edge yaw. All authored observe/rest anchors reachable. Reported, not hidden or weakened.
- npx tsc --noEmit exit0; format/schemas/bible sync exit0.

### What tests assert

- Sixth provisional registration; one native Mallow (curlet peach) spawns Snow Plaza; H01–H04 unchanged.
- Exactly nine unique types row-major with expected cells/cap/body/snow surface. Each tile alone validates its slots and all four rotations.
- 12/12 joins valid; levels [0,1,1,0,0,1,0,0,0]; one nav component;30 physical colliders; authored solids/passables checked. Raised terrace sample y.25 vs plaza y0.
- **Real route:** Curlet from Snow Plaza nearest walkable to Snowy Slope raised goal climbs, peak feet y>.23 m, finishes within.2 m, no water sample, no static intersection. Proves single-level climb on Snow Plaza→Snowy Slope; not a footstep tour of every tile.
- Lake centre is blocked water y−.16; adjacent snow bank walkable. No new icy traversal rule.
- Opening snow.5, frozen lake, zero liquid floaters,140 dry snow seeds excluding4 pond cells, hearth values, palette/material keys,13 GLBs loaded by real prop loader, size/tri/material/attributes bounded.

### Real Studio evidence (Chromium host, not Desktop substitute)

Harness tools/evidence/frostveil-studio.mjs, isolated port5196, real Studio same PocketWorld. Final clean rerun after all final assets: **ok:true,27 captures,0 browser errors,0 WebGL errors,0 failed requests**. Report reports/frostveil/studio-shots/studio-report.json started00:41:27Z generated00:43:51Z after corrected lantern. Earlier in-progress runs rejected.

**Dynamic accumulation measured:** opening winter/rain0/snow.5/precipType snow, precipitation draws **160** snowflakes, seeded snow surface summary rises **.72942→.75095→.77105→.79260→.81417→.83432** over six samples ~1.8 s apart (Δ+.10490). Actual UI preview overrides: autumn rain.8 gives rain.797,snow.002,wetness.01118→.24021, pooled water rises; back to winter snow.85 gives snow.848,wetness→.37 etc, packed cover.82465→.87355. Demonstrates override and gradual transitions; rain is deliberate debug preview, not natural winter weather.

**Presented motion:** stationary fresh zoom on crystal cliff, snowfall-a/b.png ~1.416 s apart. Whole-frame diff changed **149,325 pixels >4/255 (5.4%)**, snowDrawn160 both. Includes falling snow plus possibly other live animation; not an isolated optical-flow metric.

**Footprints — dedicated final-asset real-walk capture:** the main clean report's automated footprint step was flaky (result not-captured); it is not misrepresented as captured. A separate focused run on the same final assets and same real Studio produced footprint-focused.json, ok:true, 0 browser/WebGL errors, plus studio-frostveil-footprints.png. A real canvas click walked Curlet on Snow Plaza (cell index469, canonical3): deformation **0→.5342**, active marks **1→16 (all snow)**. After14.3s of continuing opening snow, deformation recovered **.5342→.35948**, marks17 and snow-mark alpha sum **10.6027→7.2016**. Both observedDeformRecovery and observedSnowMarkFade are true. Final dusk screenshot also visibly shows dark rounded paw prints in Snow Plaza. These are the shared bounded painted surface marks/deformation, not displaced snow geometry.

**Captured:** complete day3×3,later accumulated,snow overlay,front,side,top,overlays,scale,pan; close-ups all nine tiles; evening,dusk,dusk cottage/hearth/igloo; rain,snow preview,snowfall pair. Real rendered page PNGs with Studio UI, not mockups. Final hand review: cottage warm, lantern panes amber, dusk hearth orange-teardrop flames cast warm pink/amber on surrounding snow, igloo amber interior/cushion against moonlit snow, lake pale-blue, all nine readable in final day. Sampled Studio HUD info:9 tiles,41 props,358 walkable cells,440 calls,1,175,524 tris,~60–64 fps under Chromium. Host-dependent, not Desktop benchmark.

### Actual Desktop Runtime — real Electron on built dist

Harness tools/evidence/frostveil-desktop.mjs adapted proven H04 runner; **Electron45.7.0 dev runtime on dist/, not packaged exe**, isolated staged profile, --no-sandbox workaround as H04. Window **460×430 CSS px,DPR1**, fixed World Camera45/33, solo Frostveil9 tiles, winter15.8h opening snow. Values from reports/frostveil/desktop/raw/*/report.json; engineer summary under reports/frostveil/desktop/.

| Scenario | Target | FPS | CPU frame ms | p95 ms | GPU ms | Calls | Triangles | Working set MB | Heap MB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| High active focused | 60 | 59.98 | 6.80 | 9.09 | 7.331 | 383 | 1,154,082 | 1351.4 | 107.79 |
| Medium active focused | 60 | 59.99 | 6.74 | 9.53 | 6.619 | 383 | 1,150,626 | 1313.0 | 106.38 |
| Low active focused | 30 | 30.00 | 3.11 | 4.45 | 2.161 | 204 | 581,536 | 1323.6 | 86.14 |
| High + user cap30 | 30 | 29.94 | 4.80 | 6.49 | 6.793 | 383 | 1,154,082 | 1333.2 | 106.40 |
| Medium + user cap15 | 15 | 14.93 | 5.21 | 7.33 | 6.172 | 383 | 1,150,626 | 1313.4 | 106.42 |

All five exit0 with zero reported page errors. Low disables shadows and halves particleScale; Medium uses.75; High1. Low still retains blue-shadow snow caps, warm cottage windows, hearth shape, icy pond and rounded igloo. Desktop screenshot h05-high-active--desktop-high.png shows actual black desktop widget with falling snow, cottage/willow/hearth/igloo/lake and known pre-existing first-run onboarding card overlaying center (isolated profile does not dismiss it). Not claimed absent.

**Performance interpretation — not all green:** active fps targets met including caps. But H05 is materially heavier than prior H04 reference: H04 High59.95fps/frame2.87ms/GPU2.687ms/416 calls/968,478 tris/1365.6MB; H05 High59.98fps/frame6.80ms/GPU7.331ms/383 calls/1,154,082 tris/1351.4MB. Draw calls/working set slightly improve, triangles +~185.6k and GPU timer +~4.64ms. Different runs, not isolated A/B. Low GPU2.161ms far healthier than High7.331ms. Snow/emissive pixel work are plausible contributors, not proven cause. **Unfocused/blur and H05-inclusive36-tile real Desktop runs are follow-up, not among these five raw runs.** Existing hard-wired four-habitat world fixture excludes Frostveil; prior reports/world-scalability measured that36-tile fixture on earlier runtime, not H05-inclusive. Shared architecture/tests still support max world; no fair new H05 world-perf claim.

### Desktop follow-up runs — same actual Electron harness, final summary includes12 scenarios /14 measured results

The engineer added the remaining real Electron runs after the first five-row subset above. Raw directories now contain12 scenarios and summary reports14 measured results (focus-cycle has three phases); all exit0, zero parsed errors/page problems,13 actual PNGs. Additional actual results:

| Scenario / phase | Target | FPS | CPU frame ms | p95 ms | GPU ms | Calls | Triangles | Working set MB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| High focus-cycle opening active | 60 | 54.97 | 4.81 | 7.63 | 10.799 | 383 | 1,154,082 | 1350.4 |
| High focus-cycle real unfocused | 22 | 21.83 | 5.23 | 8.57 | 7.861 | 383 | 1,154,082 | 1427.6 |
| High focus-cycle returned active | 60 | 59.63 | 4.01 | 5.67 | 6.678 | 383 | 1,154,082 | 1387.7 |
| High explicit full snow preview override | 60 | 59.97 | 5.49 | 7.80 | 9.759 | 383.25 | 1,166,882 | 1369.6 |
| High dusk warm-hearth close view | 60 | 59.92 | 4.47 | 6.26 | 8.606 | 384 | 1,154,082 | 1352.6 |
| High night warm-hearth | 60 | 59.95 | 4.94 | 7.15 | 8.500 | 384 | 1,154,082 | 1355.7 |
| World Lab High, 36 visible tiles/4 habitats, clear | 60 | 58.85 | 11.88 | 14.70 | 10.999 | 1187.88 | 3,400,194 | 2525.3 |
| World Lab Medium, 36 tiles/4 habitats, clear | 60 | 58.82 | 12.22 | 14.44 | 11.295 | 1190.88 | 3,389,218 | 2507.1 |
| World Lab Low, 36 tiles/4 habitats, clear | 30 | 20.37 | 14.95 | 19.93 | 73.329 | 1140.67 | 3,289,512 | 2505.8 |

Real unfocused power-saving works on H05: High adaptive60/22 drops to **21.83 fps** target22, then returns to59.63. First active phase54.97 is below60; no warm-up discard was applied, so report it honestly. Explicit --weather=snow override reaches weather snow1.0, still59.97 fps, GPU9.759ms (higher than opening snow.5 GPU7.331). Dusk/night actual Desktop screenshots h05-dusk-hearth and h05-night-hearth show the real black desktop widget with **no onboarding card**, cool blue night snow, warm amber cottage windows/lanterns, glowing igloo mouth and an orange hearth surrounded by pink warm snow. This confirms actual Desktop runtime presentation beyond Studio.

**36-tile actual Desktop context refreshed:** world-lab High/Medium/Low ran the existing built-in four-habitat fixture (forest-glade, moonbell-springs, sakura-retreat, autumn-hollow) with36 visible tiles and4 habitats, not Frostveil. High58.85 and Medium58.82 are slightly under60 target; Low20.37 misses30 target badly. World Low reports GPU73.329ms mean with a4,018.69ms max outlier; prior runs showed weak Low/world behaviour, and this run is recorded as a real shortfall, not an H05-specific regression or success. World screenshots world-lab-high-36/medium/low show a packed36-tile diorama with onboarding card overlay; prior max-world fixture excludes H05. Therefore the architecture and current four-habitat max world are exercised, but a Frostveil-inclusive four-habitat world benchmark remains a legitimate follow-up. No H05-specific rendering policy was hardcoded; shared tiers/caps/focus logic produced these rows.

## 5. Technique Library, skills, trace

- New **trial** records: alpine-snow-terrace-kit, matte-ceramic-frozen-lake, bounded-hearth-firelight. Library **39→42**, validated remains **5**, no new validated claim. Each includes measured evidence and explicit limits.
- Reused without duplicating: reactive-surface-memory, owner-material-snow-catch, seasonal-habitat-atmosphere, shared water IBL/reflection, instanced particle/prop techniques. No with/without benchmark; no status upgraded.
- blender-interchange-qa actual third use appended to registered skills for clean-process13-asset run. No fabricated skill IDs/installs. Direct bpy authoring not claimed as registered blender-asset-qa execution. No new video-learning claim.
- Detail reports/frostveil/SKILL-AND-TECHNIQUE-TRACE.md, ADR0042, docs/consolidation/20261216-frostveil-village.md.

## 6. Known limitations / follow-ups

1. Art provisional procedural stylization differs from painted concept; human visual review required; no approval recorded.
2. Actual Desktop covers solo H05 High/Medium/Low, caps30/15, explicit full snow, dusk/night, real unfocused/return and36-tile existing four-habitat world (High/Medium/Low). Still unmeasured: Frostveil-inclusive four-habitat world and real constant-cap focus switching; prior evidence is not substitute. World Low20.37fps is a real shortfall; solo first focus-cycle active54.97 then59.63 is reported as measured.
3. High/Medium CPU/GPU frame cost regressed versus H04 reference despite fewer calls/slightly lower working set. Profile before production parity claim.
4. Snowflakes reuse existing pool; somewhat crisp/round in Studio. No independent per-material snow thickness probe. Footprints are shared painted marks not displaced snow geometry.
5. Frozen ice opaque stylized ceramic, no melt/skating/refraction. Hearth mesh fire not simulation; smoke subtle. Raised terrain integer slab levels not continuous heightfield.
6. Only2 owner pines for readability, one willow; two inherited anchor notices remain. No new third-party assets/plugins/services.

## 7. Reproduce

npm run check; npm run build; npm run production:smoke; headless builder above; node tools/evidence/frostveil-interchange-qa.mjs; Studio helper on isolated port; Desktop helper needs built dist+installed Electron. Never push local history; manifest dry-run only. No push authorized or performed.
