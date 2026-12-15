# Habitat 03 — Autumn Hollow (H03) — build & validation report

**Status: provisional — technical validation only; no human art approval.** `approved/`, `assets/golden/`, real player saves and owner-supplied raw models were not modified. No public push was performed.

- Date: 2026-12-15 (Asia/Bangkok)
- Task branch: `feat/habitat-03-autumn-hollow`, worktree `C:\Users\phcar\Dioramates-worktrees\autumn-h03`, created from local `main` `8b3becf53cfc4a30a5328478d5b8dfc449cd67cf` (after H02 Sakura Retreat and the owner-tree/admission-gate work).
- Owner concept: `assets/concepts/habitats/h03-autumn-hollow/Autumn-Hollow-concept.png` (copy of owner `Autumn Woodland Modular Toy Diorama.png`, SHA-256 `ad77257c6fee7d2dce72dba827bd93fec783cc68247e8d6c092cc1c3fb5dc45c`), used as fixed target only.
- Outcome: **Habitat 03 Autumn Hollow is registered, playable and reusable** — 9 modular tiles, 14 new reusable GLBs, 4 owner-maple placements, a content-driven autumn atmosphere profile, autumn leaf lifecycle (falling/tumble/drift/accumulation/contact scatter/rain-wet litter/floating debris + landing rings) and a Fresnel IBL water sheen. Tests, Blender QA, interchange QA, Studio captures, A/B and packaged Desktop runs are on disk; detailed caveats are below.

## 1. What was built

| Area | Delivered |
|---|---|
| Scene | `content/scenes/autumn-hollow.json` — id `autumn-hollow`, label **Autumn Hollow**, seed 43, provisional, nine row-major tiles; registered in `HABITAT_SCENES` (`src/core/content.ts`) and the Electron Habitat menu (`electron/main.cjs`). Habitat scenes now **4**. |
| Tiles | A1 `amber_maple_grove`, A2 `golden_spring`, A3 `autumn_woodland` / B1 `pumpkin_patch`, B2 `woodland_crossing`, B3 `leaf_meadow` / C1 `acorn_garden`, C2 `amber_pond`, C3 `hollow_log_retreat`. 12/12 seams valid; **one nav component**, **339 walkable cells**, 41 POIs of which **37 reachable** (4 tree perches are off-grid by design); 0 validation errors, 0 scene/nav/palette/scale warnings. |
| Creature | One Curlet, variant `maple`, name **Cider**, spawned at `leaf_meadow` (open meadow pocket, B3). Existing body/behaviour untouched; it walks the nav graph across the B2 bridge to the C3 log rest anchor (tested), and in real Studio runs displayed `spot_butterfly`, `notice_gust`, `shelter_from_rain`, `drink_at_pond`, `watch_butterfly`. |
| New objects | **16** added to `content/objects.json` (49 → **65** total): `autumn_maple_tree`, `autumn_golden_tree` (owner-maple placements), `woodland_waterfall`, `woodland_bridge`, `hollow_log_retreat`, `lantern_post`, `pumpkin_patch`, `rustic_fence`, `tree_stump`, `fallen_branch`, `woodland_mushrooms`, `acorn_forage`, `autumn_leaf_pile`, `autumn_rocks`, `autumn_bush` (H .58 m), `cattail_reeds` (reuses `stepping_stones`). Colliders, anchors, sway materials, particle emitters and metric heights aligned with measured GLB bounds. |
| New reusable assets | 14 Blender-authored GLBs under `public/assets/environment/autumn/` + 14 `.blend` sources under `assets/environment/autumn/` (tracked locally; blends are publication-excluded). **158,478 tris / 5,705,116 B (5.44 MiB)** total; largest 1.058 MB. Builders: `tools/assets/build_autumn_heroes.py` (4: waterfall, bridge, hollow log, lantern post) and `tools/assets/build_autumn_props.py` (10: pumpkin patch, fence, stump, fallen branch, mushrooms, acorns, rocks, bush, leaf pile, cattails). |
| Owner trees | **Zero new tree geometry.** One hero `autumn_maple_tree` at A1 (scale .95 → 3.42 m) and three `autumn_golden_tree` at A3 (scales .94/.88/.86 → 3.38/3.17/3.10 m; all ≥ 3.0 m tree standard), reusing owner `tree_maple_v1.glb` through the existing `tree_v2` blend/runtime recipe. `treeSelection[]` records source/runtime/owner/notes; raw owner GLB untouched; no maple/sakura/tree GLB exists in `public/assets/environment/autumn/` (`tree_stump` is a cut-stump prop). |
| Palette / materials | Palette **161 → 171** (+10: `pumpkin_orange`, `pumpkin_orange_dark`, `pumpkin_stem`, `rope_tan`, `acorn_nut`, `acorn_cap`, `hollow_bark_shadow`, `autumn_water_shallow`, `autumn_water_deep`, `autumn_water_foam`), 0 out-of-range. Materials **97** (+9: pumpkin trio, rope_tan, acorn nut/cap, hollow_bark_shadow, `autumn_waterfall_sheet` extending `waterfall_sheet`, `autumn_basin_water` extending `basin_water`). Existing autumn leaf/bark/wood/stone/moss/mushroom/lantern colours reused. |
| Environment content | 50 H03-only initial leaf patches in `environment.surfaces.initial` (amounts .14–.42; other scenes ignore nonexistent tile ids). `environment.json` shared defaults not changed. |

### The nine tiles (composition)

| Row | Tile | Key content / reason to visit |
|---|---|---|
| A1 | `amber_maple_grove` | Hero owner maple at centre; tree stump, red toadstools, lavender rocks, autumn bush, leaf piles, stepping stones. Focal canopy mass. |
| A2 | `golden_spring` | `woodland_waterfall` (fluted autumn sheet between rounded boulders into foamed basin); leaf-littered spring banks, rocks/bush/mushrooms. |
| A3 | `autumn_woodland` | Three owner golden maples as a grove, fallen branch, moss rocks, leaf piles, two autumn bushes. Secondary mass framing the waterfall. |
| B1 | `pumpkin_patch` | Ribbed pumpkins + tendrils, `lantern_post`, three `rustic_fence` runs, autumn bush, leaf pile, rocks, stepping stones. Readable mid-left vignette. |
| B2 | `woodland_crossing` | `woodland_bridge` (H02-identical walkable deck contract) over the stream; cattails, rocks, bush, leaf litter. Physical route between top and bottom halves. |
| B3 | `leaf_meadow` | **Open, walkable, leaf-strewn meadow** with Cider; rocks, bush, leaf piles, mushrooms; meadow flowers are represented by leaf-pile props, **no white/yellow flower geometry** (worldInfo.flowers = 0 — gap vs concept). |
| C1 | `acorn_garden` | Giant acorn still-life with caps, nubs and leaf sprigs; fenced corner (2 fences), bush, cattails, rocks, toadstools, leaf piles. |
| C2 | `amber_pond` | Basin water with autumn shallow/deep palette + warm Fresnel sheen; lavender bank rocks, two cattail groups, floating amber/gold leaves drifting and rippling, leaf litter. |
| C3 | `hollow_log_retreat` | Rounded bark hollow log with hoops, deep interior, cushion + checked blanket/bolster, warm glowing hanging lantern, red toadstools, stepping stones, stump, rocks, leaf piles. Cider's `rest_front` anchor at local z +.72. |

## 2. Systems added or changed (shared runtime; no fork)

| File / content | Change |
|---|---|
| `src/core/schema.ts` + `schemas/scene.schema.json` | Optional `SceneSchema.atmosphere` (`SceneAtmosphere`: `defaultSeason`, `startHour`, `leaves`, `floating`, `water`). Regenerated schema. Existing scenes remain valid. |
| `src/core/atmosphere.ts` (new) | Pure helpers `atmosphereLeaves`, `atmosphereFloating`, `atmosphereStartHour` returning merged copies; never mutates shared content. |
| `src/world/world.ts` | Resolves effective leaf config (`leavesCfg`/`resolveLeaves`), uses it for the leaf field and `dropLeaf`/land ripple, sets opening season/hour from `atmosphere`; updates effective config on environment change. |
| `src/render/terrain.ts` | `waterParams` merges per-world atmosphere floating + water overrides (colours, opacity, roughness, envIntensity, reflectionColor/Strength) into a copy; shared defaults untouched. |
| `src/render/water.ts` | `WaterParams` accepts optional roughness/envMapIntensity/reflection/reflectionStrength; sets material roughness/env intensity; adds `uReflect`/`uReflectStrength` uniforms (declared in GLSL COMMON) and a Fresnel-weighted warm additive sheen over existing IBL reflection, riding ripple normals; cache key `pb-water-v4`. Strength 0 when no atmosphere. |
| `src/studio/panels/behavior.ts` | Fixed "drop a leaf on the pond" helper: resolves a basin/pond tile (`pond_inlet`/`pond`, row-string cells) and averages only that tile's water cells instead of all water across the habitat. |
| `content/techniques.json` / `bible/11…` / `bible/decisions/0037-…md` | New trial records, H03 application evidence on reused trials, ADR 0037; Bible blocks regenerated. |

### New trial techniques
- **`seasonal-habitat-atmosphere`** (`behavior-environment`) — content-driven per-scene season/hour/leaf/floating/water profile via pure merges and per-world effective config.
- **`stylized-water-reflection-sheen`** (`water-wind-vfx`) — Fresnel/IBL warm sheen + per-habitat water roughness/env intensity; no extra pass/draw call/program.
- **`autumn-leaf-lifecycle`** (`behavior-environment`) — config recipe composing existing shared wind/surface/debris/ripple/particle systems (not a new engine).

Updated reused trials with H03 evidence: `reactive-surface-memory` (v2), `floating-debris` (v2), `object-local-accumulation` (v2), `owner-material-snow-catch` (v2), `layered-waterfall-sheet` (v2), `modular-kit-diorama-composition` (v2), `baked-depth-impostor` (v2), `ripple-on-contact` (v4), `stylized-planar-reflection` (v2, still **studied/deferred**). Library totals after change: **35 techniques (24 trial, 5 validated, rest studied/rejected), 20 research sources**; none newly promoted to `validated` (no controlled with/without benchmark was run). Full mapping in `SKILL-AND-TECHNIQUE-TRACE.md`.

## 3. Skills actually executed (summary; details in trace)

- **`blender-asset-qa`** (registered): both builders ran its `qa_check.py` and `review_shots.py` per asset → **14/14 pass, 0 errors / 0 warnings** (game profile, eps .001, tol .04) and 6-view sheets.
- **`blender-interchange-qa`** (registered, loaded via skill tool): `tools/evidence/autumn-interchange-qa.mjs` ran `check_export.py` in a clean background Blender per GLB → **14/14 PASS**, 0 errors (`interchange-qa.json`).
- **`environment-composition`** (first-party, loaded via skill tool): story/focal/lane/negative-space principles applied to the hand-authored 9-slot layout; verified against captures and nav/physics tests.
- **Not invoked / not claimed:** `img2threejs` (rejected in ADR 0036; paid Tripo/pinned issues/tree policy), concept-target skill (not admitted; its fixed-target + labelled-gap practice applied manually), other registered Three/Blender skills were not executed as separate scripts in H03. No skill installed or admitted in this task; registry still 65 skills / 7 sources / 39 used / 0 validated.

## 4. Validation evidence

### 4.1 Automated tests & content checks (branch)
- `npx vitest run tests/autumnHollow.test.ts` → **10/10 pass** (registration/menu; 9 tiles row-major & playable standalone; validation 0 errors/0 scene warnings; water rotations/continuity/bridge continuity; physical creature route across B1→B2 bridge→B3 and rest anchor at C3; water-entry rejection/colliders; leaf accumulation/drift/rain/scatter core; GLB material registration/flow/wet weather; atmosphere override + isolation + no mutation; owner-tree reuse/no generated trees/variant swap preserves colliders).
- Full `npm run check` after assets & water fix → **61 files / 705 tests pass** (includes H02 Sakura regression suite, Bible sync, skills verify, format/schema/typecheck). Re-run on final integrated `main` after the final technique/doc edits (see `INTEGRATION-STATUS.md`).
- `npm run validate` → **0 errors, 36 warnings** (all pre-existing skills-limitations warnings). paletteColors 171 / 0 outliers; objects 65; techniques 35; habitatScenes 4.
- Asset checks: Blender QA 14/14 0e/0w; clean-process interchange 14/14; GLB materials all registered; every primitive POSITION/NORMAL/TEXCOORD_0/COLOR_0; triangle counts and bounds match the build reports; 14 GLBs = 5.44 MiB. `npm run build`, `npm run production:smoke`, `assets:verify`, `repo:publish` dry-run recorded on integrated main (see §8 / status docs).

### 4.2 Real Studio (dev shell) — `tools/evidence/autumn-studio.mjs`
- Report `studio-shots/studio-report.json`: `ok:true`, **14/14 steps captured** (mandatory 8: day, front, side, top, nav-colliders, scale, evening, rain; extras: dusk, leaves-falling, leaf-pile, creature-leaves, leaf-pond; plus fit), **browserErrors 0, webglErrors 0, consoleMessages [], failedRequests 0**; assets/content stable during run & re-hash 0 drift; no stale pre-fix PNGs.
- Water probe (opening, rain, final, pondRerun): `waterProgramsOk:true`, `allWaterMeshesVisible:true`; 1 water program (`pb-water-v4`, healthy); 3 water meshes; live material roughness **0.11**, envMapIntensity **1.35**, opacity .92; `uReflectStrength` **0.3**, reflect **#fff4dd**, shallow **#86d2d4**, deep **#4b9fb4**.
- Final HUD sample: **60 fps · 11.0 ms · 1610 calls · 2.05M tris** (report stats fps 61.33, frameMs 11.14, calls 1610, tris 2,049,579; canvas 1456×1392 at 1920×1440). Day/holiday samples range 60–61 fps, 10.8–11.7 ms, 1,610–1,619 calls, 1.98–2.08M tris. Studio is not Desktop-tier comparable (full-detail geometry + editor shell).
- Captures (1920×1440): `studio-autumn-{day,front,side,top,nav-colliders,scale,evening,dusk,rain,leaves-falling,leaves-falling-b,leaf-pile,creature-leaves,creature-leaves-2,after-walk,leaf-pond,leaf-pond-floating}.png`; 9 tile crops `studio-shots/tiles/*.jpg` + `crops.json`; raw pond rerun `studio-pond-report.json`.
- Visual sheets (`visual/`): `concept-vs-studio-day.jpg` (owner concept vs live day + observed gaps), `multi-angle-weather.jpg` (8 views), `tiles-3x3-crops.jpg`, `leaves-interaction-strip.jpg`. Review: `VISUAL-REVIEW.md` (provisional; human gate pending).

### 4.3 Autumn interactions measured in Studio (read-only `window.pb`; real controls/clicks)
- **Falling leaves:** opening pool 4 → **89/110 live** at falling capture (second frame +1.2 s: **98/110**, peak 110), natural shedding only (`--poke-maple` not used); golden/orange leaves airborne across/beyond the diorama in evening/front/falling captures. Readings at capture: autumn · rain 0% · wet 12% · litter 37%.
- **Leaf pile + Curlet walk-through (Contact test `Place leaf pile` then `Walk Curlet here`):** three seeded grass cells on `leaf_meadow` (canonical 12/8/13 at world 3.25,2.75 / 3.25,2.25 / 3.75,2.75) leaf ≈ .793/.794/.798. Walk accepted on first attempt; Cider walked from (1.156,0,2.183) to (3.097,0,2.768); **`surfaceEvents.displaced` 49 → 62 (Δ13)**, steps 49→59; target cell leaf **12 .791→.533**, **8 .792→.444**, neighbour **13 .797→.971** (kicked leaves re-deposit); readings litter 38%→42%. Captured in `studio-autumn-leaf-pile.png`, `creature-leaves.png`, `creature-leaves-2.png`, `after-walk.png`. Honest caveat: kicked particles are small at this framing; the displacement is measured live, not inferred from the still; report observation text mentions "3 leaf contacts" for the short screenshot window (displaced 49→52→62 overall).
- **Leaf dropped on the pond (Behavior → Cause → effect; after fix):** drop target resolves **amber_pond**, centre (2.00, 3.75) m, nav code `w`, inside water, 24 pond cells; 3 real clicks → **causal.rippled 0→3 at capture** (→9 later incl. natural), amber_pond debris **10→11 at capture**, world debris [10,10,10]→[14,13,11] later; cause/effect card visible ("Leaves landed / rang the pond 32 / 3"). Captures `studio-autumn-leaf-pond.png` (mid-ripple + floating leaves), `-floating.png` (+2.4 s).
- **Autumn rain:** Weather=rain, Season=autumn, intensity 0.8 → rain 0.8, **wetness 0→0.1999**, pooled 0.005, litter 29–30%; rainHits during run soil 207, grass 745, stone 2071, water 199, foliage 180, roof 0, creature 2; fallback shared material wetness visible on stones/wood/ground; captures `studio-autumn-rain.png`, **0 errors**. (Desktop rain/snow selftest uses existing preview mapping rain→summer / snow→winter — see performance doc.)
- **Mood / lanterns:** default clear at **16.2 h** (Studio reported 16.30 h); evening slider **18.6 h** → night factor only 0.04, lanterns barely lit; supplementary real dusk capture at **19.2 h** (night 0.41) shows warm lantern post + log-den lamp and darkened trees clearly (`studio-autumn-dusk.png`). Captures were taken through real Light & Environment hour slider / checkbox.

### 4.4 Defects found by runtime evidence and fixed (honest audit trail)
1. **Water shader failed at first Studio capture** — `uReflect`/`uReflectStrength` were added to JS uniforms but not declared in GLSL; fragment compile errors made `useProgram` invalid, so all 3 water surfaces were silently missing (dry beige basins). Lead's live program probe found the diagnostics; declared both uniforms in `src/render/water.ts` COMMON. Capture harness extended to record all console/Log warnings and fail on shader/`useProgram`/`GL_INVALID`/rendering warnings. Entire Studio evidence re-captured on fixed build.
2. **Behavior "drop a leaf on the pond" landed on the bridge** in multi-water H03 — helper averaged all water cells. Fixed twice (first attempt used `t.cells.includes('w')`, but `ResolvedTile.cells` holds row strings; corrected to `.some(row => row.includes('w'))` and basin-first tile selection). Pond-only recapture verified amber_pond target, ripples +3, debris 10→11; report merged with `pondRerun` and raw `studio-pond-report.json` kept.
3. **Initial GLB QA issues** caught before integration: waterfall petal z-fighting/back-to-back faces; tree_stump z-fighting from growth-ring cracks; autumn_rocks detached pebble; cattail coplanar blades; base-offset leaf bug on fence/stump/mushrooms — all re-exported and final reports 14/14 0e/0w. Hollow log hoops narrowed to target width.
4. Test fixes only in H03 test file (tree regex matched `tree_stump`; material `extends` resolved at runtime), no weakening of shared tests.

### 4.5 Packaged Desktop — see `DESKTOP-AND-PERFORMANCE.md` for full table
Same packaged build, same flags (`--phases=active --weather=autumn --hour=16.2 --framing=diorama`), medium:
- **H03:** 59.80 fps, 5.95 ms frame, **3.561 ms GPU**, 786 calls, **1,051,066 tris**, 936.8 MB memory, 5.35% CPU.
- **H02 baselines in same build:** 59.80 fps, 5.87 ms frame, **6.186 ms GPU**, 767.5 calls, **2,004,744 tris**, 1,222.5 MB memory, 5.55% CPU.
- H03 uses ~47.6% fewer triangles, ~42% less GPU time, ~23% less memory, ~2.4% more calls; frame CPU essentially equal.
- **Shortfalls not hidden:** eco 22.55 fps (H02 22.73; one H03 1.27 s GPU outlier) and low 29.90 fps (both) remain below 60 fps — pre-existing tier issue, not fixed. H03 high 59.82 fps. Weather medium: dusk 19.2 h 59.84 fps / 3.535 ms GPU; rain 59.82 / 3.607; snow 59.80 / 4.372 (higher GPU, still smooth).
- Final packaged artifact: `release/PocketBiomes-0.1.0-mvp2-x64.exe` 499,534,870 B SHA-256 `CB2ED35E…B4F1`; `win-unpacked/Pocket Biomes.exe` SHA-256 `4F02FA62…A2CF`. Final-package sanity run (after Studio-only behavior fixes were included in the rebuild): 59.84 fps / 5.39 ms frame / 4.903 ms GPU / 804.4 calls / 1,049,482 tris / 907.5 MB — GPU sample higher than first pass; reported as variance. Desktop selftest screenshots show the first-run onboarding card over the diorama (known H02 issue; clean visuals are Studio captures).

### 4.6 Reflection A/B — see `ab/AB-REPORT.md`
Both frames real Studio, 1440×1080, paused via toolbar at displayed hour 16.316; only `atmosphere.water.reflectionStrength` toggled 0 ↔ 0.30 and scene bytes restored hash-verified (`EDDA261A…79BBC`). Live probe: uniform 0 vs .30; 3 ponds, 10 debris; 1,615 calls / 1,983,859 tris / 38 programs in **both**; 0 errors. Pixel evidence: pond ROI mean RGB shifts **+3.64 R / +2.04 G / +1.62 B** (warm bias); pixelmatch threshold .1 counts **51/53,200 ROI px (0.0959%)**, **154/1,555,200 full frame (0.0099%)**. **Honest:** sheen is subtle at blue-sky day, not a mirror; ROI/full-frame diffs also include live leaf/ripple phase differences (not tick-locked); no planar reflection, no isolated perf claim. Side-by-side `ab/reflection-off-vs-on-pond.png`, diff `ab/reflection-pond-diff.png`.

## 5. Visual review & gaps vs concept

Full review with per-intent table: `VISUAL-REVIEW.md`. Summary: strong warm autumn identity, lush readable 3×3 composition, vivid orange/gold maple canopy, charming pumpkins/acorns/toadstools/hollow-log den, visible falling/drifting leaves, teal stream + pond with floating leaves, successful rain wetness and dusk lantern mood; concept-vs-studio sheet `visual/concept-vs-studio-day.jpg` states gaps plainly:
- Four large owner maples are denser/larger than the concept's one rounded hero + three lighter yellow trees; the A3 grove merges into a broad canopy overhanging the meadow. Only uniform scaling of the owner asset was allowed; no new golden species/tint geometry.
- Shared tile caps stay bright designer-toy green vs the concept's golden-olive ground; no per-scene grass-cap palette or terrain repaint was added.
- Waterfall reads as rounded boulders + a fluted sheet (cap/pillar silhouette), no pines around it; foam uses shared cool-white `water_foam` (warm `autumn_water_foam` material is not bound to foam geometry).
- Pond reads cool teal-blue rather than amber-gold; reflection sheen is subtle (above).
- Hollow log reads as a hoop-domed bark den/oven rather than a natural hollow trunk; interior cushion/blanket/lamp are small but readable in front/day/dusk views.
- No white/yellow meadow flowers on `leaf_meadow` (`worldInfo.flowers = 0`); leaf-pile props fill the layer. Fences read slightly olive/dark in green bounce.
- Lantern glow only reads clearly from ~19.0 h (18.6 h night factor 0.04); added 19.2 h capture.
- Airborne leaf density reached the 110 cap and drifts outside tile bounds; rain reads as thin streaks + 20% wetness with a fairly bright sky; top view has clipped pale sky/sun discs at upper-right edge (real capture, not edited).

**Human art approval is explicitly pending**; agent/vision assessment is not approval. Title text "PROVISIONAL · no art approval implied" appears on the review sheets.

## 6. Owner-tree & original-IP compliance
- 15 owner trees inspected earlier (H02 library + contact sheet); H03 selected the owner maple via `tree_maple_v1.glb` and reused the existing `tree_v2` runtime/blend recipe; only uniform placement scale used; no tint/geometry changes; raw owner model untouched.
- No third-party models, textures, audio or code added; no paid API, cloud, LFS, global install, renderer/physics migration, Moonbell/Sakura redesign. No new skill installed. Concept image is owner-provided; copy tracked as concept reference (publication classification recorded in policy/manifest).
- All new art provisional.

## 7. Limitations / known risks (honest list)
- No human art review/approval yet; technical validation ≠ art approval.
- Owner maple repetition/density; shared green tile caps; no golden-olive terrain, no meadow flower geometry, no true mirror/planar reflection; foam colour; simplified silhouettes noted above.
- New systems are **trial**, not validated: no controlled with/without benchmark for atmosphere profile, sheen, or leaf-lifecycle recipe; A/B is evidence, not a perceptual gate; Desktop H02/H03 comparison is whole-habitat, one run per condition, not ABBA soak.
- H03 eco/low fps shortfalls remain; H03 eco had one large GPU max outlier; H03 high/medium smooth.
- Rain/snow Desktop selftest maps preview to summer/winter; clean autumn rain evidence is Studio; Desktop screenshots include onboarding overlay.
- Studio leaf scatter still: kicked particles small at framing; measured displacement/deposition values are the hard evidence.
- Leaf pool bounded at 110 and air particles can leave tile footprint; density tunable in content after review.
- Packaged tier table measured on first packaging pass (same runtime/content); final artifact rebuilt to include last two Studio-only behavior fixes and sanity-tested separately (above).
- Full `npm run check`, build, smoke, assets verify and publish dry-run after integration are recorded in `docs/consolidation/2026-12-15-autumn-hollow.md` / `INTEGRATION-STATUS.md` and below.

## 8. Integration, hygiene & publishing
- Branch `feat/habitat-03-autumn-hollow` (feature commit `90862e0d`) was fast-forward merged into local `main`; manifest/docs follow-ups on `main` include `27aa6cfd` (final asset manifest SHA-256 `B713DA6D…6708`) and the final documentation commit. Full record: `docs/consolidation/2026-12-15-autumn-hollow.md`; pre-merge recovery checkpoint `C:\Users\phcar\Dioramates-recovery\20261215-premerge-autumn` (bundle 60.94 MB SHA-256 `BA3F52F3…51E5F`, reports copy, logs, `MAIN-FINAL-STATE.txt`).
- Final gates on integrated `main`: `npm run check` **61 files / 705 tests pass**; `npm run build` PASS; `npm run production:smoke` PASS **16/16**; `npm run assets:verify` **1,613/1,613 valid**; `npm run repo:publish` **dry-run PASS** — 1,816 project files / **197.07 MiB** (1,817 with `PUBLISH-SOURCE.json`; target <200 MiB; max file 9.93 MiB), secret scan PASS 0 blockers / 420 warnings (413 local-user-path + 7 email), 0 forbidden/LFS/unclassified. **No push performed.** Dry-run log `main-publish-dryrun-final.log` in recovery; exact handoff tip in `MAIN-FINAL-STATE.txt` (local `main` at `92c60cc2` + warning-count wording commit).
- Real player saves/settings under `%APPDATA%\pocket-biomes` untouched — `save.json` SHA-256 `2D00D9D7…4A6F`, `settings.json` `98148D87…7369`, mtimes 2026-12-13, equal to pre-task baseline; all tests used isolated profiles. Dev scratch (`__pycache__`, `.blend1`, debug scripts, stale dev reports) cleaned; `tmp/` empty; no stash; branch/worktree preserved as integrated, not deleted.

## 9. Evidence index
| Evidence | Where |
|---|---|
| This report / trace / visual / performance / A/B | `reports/autumn-hollow/{AUTUMN-HOLLOW-REPORT,SKILL-AND-TECHNIQUE-TRACE,VISUAL-REVIEW,DESKTOP-AND-PERFORMANCE,ab/AB-REPORT}.md` |
| Studio shots & report | `reports/autumn-hollow/studio-shots/` (report + 17 PNG + 9 tiles + crops.json + raw pond report) |
| Visual sheets | `reports/autumn-hollow/visual/` (4 JPG sheets) |
| Blender QA & notes | `reports/autumn-hollow/blender-qa/` (heroes/props build reports + notes + 14 six-view sheets + 6 single views per asset) |
| Interchange QA | `reports/autumn-hollow/interchange-qa.json` |
| Desktop | `reports/autumn-hollow/desktop/` (6 JSON incl. final-package sanity + shots) |
| A/B | `reports/autumn-hollow/ab/` (2 frames, crops, diff heatmap, pixelmatch JSON, live state JSON, report) |
| Concepts & asset builders | `assets/concepts/habitats/h03-autumn-hollow/`, `tools/assets/build_autumn_{heroes,props}.py`, `tools/evidence/autumn-{studio,ab,interchange-qa}.mjs`, `autumn-visual-sheet.py` |
| Tests / schema / ADR | `tests/autumnHollow.test.ts`, `schemas/scene.schema.json`, `bible/decisions/0037-autumn-hollow-atmosphere-and-reflection.md` |
| Consolidation / recovery | `docs/consolidation/2026-12-15-autumn-hollow.md`, `INTEGRATION-STATUS.md`, `RECOVERY.md`, external checkpoint under `C:\Users\phcar\Dioramates-recovery\` |
