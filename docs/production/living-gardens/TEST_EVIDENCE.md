# Living gardens — test evidence and validation record

Date: 2026-12-18 (Asia/Bangkok) · Branch baseline `00fe8af9` → recovered task branch `codex/living-gardens` → integrated local `main` · Environment: Windows x64, Node v26.13.1, npm 11.20.0, project Electron/Playwright test harness, GPU reported as **AMD Radeon(TM) 860M Graphics**, ANGLE Direct3D11 (evidence scripts use isolated disposable profiles, never a real player save).

Companion records: [Implementation progress](IMPLEMENTATION_PROGRESS.md) · [Known issues](KNOWN_ISSUES.md) · [Recovery and handoff](RECOVERY_AND_HANDOFF.md) · [Backlog](../BACKLOG.md) · [Habitat catalog](../HABITAT_CATALOG.md).

## 1. Pre-recovery baseline (before any implementation change)

After creating the recovery checkpoint but before editing any source/test/tool:

| Check | Actual result |
|---|---|
| `npm run typecheck` | exit 0. |
| `npx vitest run tests/livingGardens.test.ts` | **16/16 passed**. |
| `npm run check` | **exit 1 — 121 files, 1 failed / 120 passed; tests 1 failed / 1,471 passed of 1,472.** The only failure was `tests/repoPublishing.test.ts > asset manifest > covers every excluded tracked file…`: Astra's five newly recovered evidence files had just become tracked in the checkpoint, and `publishing/asset-manifest.json` was stale. Typecheck, validate, format, schemas, Bible, skills verify and i18n had passed before the test stage. |
| `npm run validate` | exit 0: **0 errors / 47 warnings** (13 non-skill warnings incl. 4 pre-existing +9 new-garden; 34 skill-use notices). Full summary `habitatScenes=20`, paletteColors455, physicalColliders28, walkableCells404, navComponents1, pois23, reachablePois18, familyPreps6, compositionLayouts7 etc. |
| `npm run build` | exit 0 when invoked through command shell (first PowerShell `2>&1` pipe reported a NativeCommandError wrapper even though Vite printed success; rerun with explicit `$LASTEXITCODE` confirmed **build exit=0**, `✓ built in ~1s`). Only the existing large-chunk (>1500 kB) warning appeared. |

**Cause and fix of the one baseline failure:** the manifest is generated metadata (AGENTS repository hygiene). `npm run assets:manifest` regenerated `publishing/asset-manifest.json` adding the five recovered living-gardens evidence entries (9,199 excluded files, 4.60 GiB, SHA-256 `36b4e50267de850d6b4dd100faa1f0eaae972d39da534136fd56f377182bdc82` at that checkpoint stage). `npx vitest run tests/repoPublishing.test.ts` then passed **10/10**. No assertion was weakened or skipped. The manifest was regenerated again after the final recovery evidence was staged (final numbers in §6/recovery report).

## 2. Final automated gates

Command: `npm run check` (typecheck → validate → format:check → schemas:check → bible:check → skills:verify → i18n:check → vitest run), executed from the final working tree through `cmd /c` to capture the true exit status without PowerShell stderr noise.

| Gate | Final actual result |
|---|---|
| **Overall `npm run check`** | **exit 0** |
| Typecheck (`tsc --noEmit`) | exit 0 |
| Validate | exit 0 — **0 errors, 47 warnings**: paletteColors455, paletteOutOfLimits0, tiles9, objects14, connections12, badConnections0, habitatScenes20, skills65, techniques68, etc. |
| Format check | passed after running canonical `npm run format` on the edited `content/skills.json` (`formatted: content\skills.json`, only one file; canonical formatter expanded the new use arrays; no semantic change). |
| Schemas check | **schemas up to date** |
| Bible check | **Bible up to date (57 generated blocks in 18 chapters)** after `npm run bible:sync` regenerated the skills-use row in `bible/13-hybrid-pipeline-and-skills.md` from `content/skills.json`; prose addition in `bible/01` is outside generated blocks. |
| Skills verify | passed (65 registered skills unchanged equals pinned records; new use entry is metadata for an already `used` skill and did not alter source/hash verification). |
| Localization `i18n:check` | **PASS** — source en-US, required en-US + th-TH; **1,766 keys in 27 namespaces**; en-US 1,766/1,766 (100.00%) 27 catalogs 21 plural/10 select; th-TH 1,766/1,766 (100.00%) 27 catalogs 3 plural/10 select; references 602 literal +1,164 ID/content-driven, 735 content metadata refs (721 unique); unused 0; hardcoded UI hits 0. |
| Vitest | **121 test files passed (121); 1,489 tests passed (1,489)**, duration ~18.4 s. No skipped/todo tests reported. |

**Test-count reconciliation vs Astra's report:** Astra reported 1,472 automated tests passed. The recovered branch actually had 1,472 tests with 1 failing before the manifest refresh (1,471 passed). After the generated manifest fix it was 1,472/1,472; recovery then added **17 tests** in `tests/livingGardens.test.ts` (16→33), making the final actual total **1,489 tests in 121 files**, all passing. Production build, both catalogs and physics were independently rerun as recorded below; none of Astra's test edits was reverted or weakened.

## 3. Targeted unit/integration tests added in recovery

`npx vitest run tests/livingGardens.test.ts` → **33/33 passed** (~0.2 s). The original 16 tests remain; new integration coverage (17 tests):

- The solo warning snapshot is one test that loops over all 13 gardens, asserting zero errors and each garden's exact known spatial warning-code counts. The other 16 new tests come from four table tests × four composed groups =16; together with the original 16 tests the file has 33.
- For each of **G1–G4** (4 × 4 =16 tests): (1) 36-tile composition of four different gardens, 9 tiles/habitat, `composition.issues []`, `waterByHabitat` equals member recipes and shared `atmosphere` equals first-habitat source; (2) exactly one nav component containing all walkable cells, every POI with a cell reachable, known `poiIssues` list (only Ember's two optional anchors in G3); (3) all **60 adjacent tile seams**: a 2×2 coordinate grid contains 60 right/down adjacency pairs; equal level and origin y; contiguous origins ±2 m; **1,120 non-water physical samples/group** with y difference <1e-6 m; exact list of zero-direct-crossing seams and exact cross-habitat zero list (`crystal-cavern:geode_glowcaps>oasis-ruins-sanctuary:jade_sun_archive` only); (4) six habitat-pair A* routes per group (24 total), each path visits both endpoint habitats, plus exact spatial warning-code counts per group (errors 0).
- No snapshot was auto-written to bless a failure; every expected count/list was derived from the inspected static run and asserted explicitly.

## 4. Production build and physics

- **`npm run build`**: **exit 0**, Vite production build writes `dist/` (index.html, desktop.html, desktop + Studio assets). Only existing warning: some chunks >1500 kB after minification (not a new failure; no optimization claim). Build artifacts are ignored and were not committed.
- **`npm run production:physics`**: **exit 0 — 16/16 gates pass**, evidence `reports/tmp/toolchain/physics.json` (ignored generated path): ground-contact/grounded-every-tick, height-locked; wall/nav-denies-crossing, cannot-cross, positive-control-fires; fall/contact-lost-at-edge, gravity-drop, deterministic-body-sync; water/denied-before-movement, straight-segment-crosses-water, route-avoids-water, crosses-banks-on-land; seam/astar-routes-around, follows-path-across-seam, no-penetration, crossed-outside-footprint. This is the same count/categories as Astra reported, independently rerun.

## 5. Static habitat / 36-tile evidence

Command: `node tools/living-gardens/validate-static.ts` → exit 0, writes [static-validation.json](../../../reports/production/living-gardens/recovery/static-validation.json). It is read-only over `content/`; no caches/profiles touched.

| Group | Four habitats (lab origins in order) | Tiles | Walkable cells / components | Generated POIs | A* habitat pairs | Seams with direct walkable crossing | Non-water physical samples / mismatches | Warning codes |
|---|---|---:|---|---:|---|---:|---|---|
| G1 | forgotten-hollow, oasis-ruins-sanctuary, countryside-waterfall-village, fantasy-tea-garden | 36 | 1,290 / [1290] | 166 | 6/6 ok | 55/60 | 1,120 / 0 | STRUCTURE_CLEARANCE |
| G2 | frostland-kingdom, pastel-french-garden, golden-oasis, enchanted-twilight-forest | 36 | 1,268 / [1268] | 154 | 6/6 ok | 55/60 | 1,120 / 0 | CANOPY_OVERLAP, STRUCTURE_CLEARANCE |
| G3 | mossy-sanctuary, ember-valley, alien-lunar-garden, clockwork-botanical-garden | 36 | 1,193 / [1193] | 173 | 6/6 ok | 55/60 | 1,120 / 0 | DENSITY×3, OPEN_SPACE×2 |
| G4 | crystal-cavern, forgotten-hollow, oasis-ruins-sanctuary, countryside-waterfall-village | 36 | 1,234 / [1234] | 182 | 6/6 ok | 54/60 | 1,120 / 0 | DENSITY, OPEN_SPACE |

All 4 groups: compositionIssues `[]`, unreachable POIs with cell `[]`, local water profiles 4/4 distinct member keys, local discovery target reachable true for each habitat, all 60 seams level-matched, max physical height delta 0 m, 80 water-edge samples skipped per group. G3 has the two documented Ember anchor poiIssues; no POI with a cell is unreachable. Colliders preserved: each group terrain156 + boundary56; object 53/44/54/55; blocking slots44/36/46/47. Full warning strings, per-garden fields and every seam detail are in the JSON; human-readable disposition in [KNOWN_ISSUES](KNOWN_ISSUES.md).

Per-solo static: all 13 errors 0. 9 warnings in four gardens (Ember density+open space, Alien density+open space, Clockwork density, Crystal density+open space; plus Ember's 2 nav anchor notices). 8 other gardens have no spatial/anchor CLI warning. Behavior-tag messages are in `gardens[].behaviorWarnings` (see KNOWN_ISSUES §D / BL-0062).

## 6. Built Electron runtime evidence

Commands (after `npm run build`):

```powershell
node tools/living-gardens/validate-runtime.mjs --phase=solo
node tools/living-gardens/validate-runtime.mjs --phase=connected
```

Each run stages a disposable copy of the current built app (electron + content + package.json + dist junction) under the OS temp directory with Low integrity, writes isolated fixture profiles and closes Electron after each scenario. The final connected rerun uses HUD-hidden screenshots; data files under [recovery/](../../../reports/production/living-gardens/recovery/).

### 6.1 Solo gardens (`runtime-solo.json`)

**13/13 scenarios completed, errors [] (0 page/console errors).** Each is a real Electron desktop-mode `PocketWorld` at Max **960×720**, high quality, adaptive off, focused 60 FPS, empty roster fixture. Frame stats come from **180 requestAnimationFrame callbacks after 2.6 s warm-up (179 intervals recorded after the first timestamp)**; GPU ms from the GPU timer `world.gpu.lastMs` when finite; draw calls/triangles from `renderer.info.render`. Short samples, not a soak.

| Garden | Median FPS | Frame p50 / p95 ms | GPU p50 / p95 ms | Draw calls | Triangles |
|---|---:|---|---|---:|---:|
| Forgotten Hollow | 59.88 | 16.7 / 17.2 | 8.023 / 9.508 | 381 | 2,009,376 |
| Oasis Ruins Sanctuary | 59.88 | 16.7 / 17.2 | 5.044 / 5.610 | 483 | 2,194,560 |
| Countryside Waterfall Village | 59.88 | 16.7 / 17.3 | 2.401 / 3.098 | 378 | 721,542 |
| Fantasy Tea Garden | 59.88 | 16.7 / 17.3 | 5.176 / 5.656 | 455 | 2,423,558 |
| Frostland Kingdom | 59.88 | 16.7 / 17.4 | 3.357 / 5.836 | 315 | 677,464 |
| Pastel French Garden | 59.88 | 16.7 / 17.3 | 2.656 / 4.390 | 508 | 843,320 |
| Golden Oasis | 59.88 | 16.7 / 17.3 | 2.864 / 3.825 | 501 | 948,060 |
| Enchanted Twilight Forest | 59.88 | 16.7 / 17.3 | 4.821 / 5.579 | 376 | 2,014,440 |
| Mossy Sanctuary | 59.88 | 16.7 / 16.9 | 5.562 / 6.361 | 392 | 2,073,594 |
| Ember Valley | 59.88 | 16.7 / 17.3 | 3.350 / 5.369 | 309 | 541,960 |
| Alien Lunar Garden | 59.88 | 16.7 / 17.2 | 2.299 / 3.563 | 261 | 499,092 |
| Clockwork Botanical Garden | 59.88 | 16.7 / 17.4 | 2.769 / 4.241 | 421 | 670,568 |
| Crystal Cavern | 59.88 | 16.7 / 17.4 | 1.945 / 3.144 | 301 | 550,456 |

Final per-entry fields are recorded in [runtime-solo.json](../../../reports/production/living-gardens/recovery/runtime-solo.json); GPU samples =179 finite timer samples per solo entry. Range summary: frame p50 16.7 ms all; p95 16.9–17.4 ms; p99 17.0–17.7 ms; GPU p50 1.945–8.023 ms; GPU p95 3.098–9.508 ms; calls 261–508; triangles 499,092–2,423,558; all focused, all viewport [960,720], GPU renderer string `ANGLE (AMD, AMD Radeon(TM) 860M Graphics (0x00001114) Direct3D11 vs_5_0 ps_5_0, D3D11)`. GPU values are timer samples; no value is inferred from CPU frame time.

Clean recovery previews (HUD/UI hidden only for the capture, after performance sampling): [solo/](../../../reports/production/living-gardens/recovery/solo/) 13 PNGs; weather rotor captures [weather/countryside-waterfall-village.png](../../../reports/production/living-gardens/recovery/weather/countryside-waterfall-village.png), [weather/clockwork-botanical-garden.png](../../../reports/production/living-gardens/recovery/weather/clockwork-botanical-garden.png).

#### Rotor/weather scenarios (same solo JSON `rotor`)

Manual advancing of the real `world.update` was used to freeze background timing: initial clear morning/afternoon state recorded; then `clock.hour = 18.7`, `setWeatherPreview('rain', 1)`, then 160 steps × 0.04 s with presentation on. Both checks arrays are all true.

| Landmark | Object / axis / parts | Start state | End state | Checks |
|---|---|---|---|---|
| Countryside Waterfall Village — Barley Windmill | `barley_mill`, z, 16 | t=6.0712 s, hour10.4849, rain0, angle −1.83941 rad, speed −0.38984 rad/s | t=12.4712 s, hour18.8422, rain1, angle −4.67825 rad, travel −2.83884 rad, speed −0.39851 rad/s, target −0.37182, error 0.02669 rad/s | rotates, speed changes, rain ramp, hour advanced, finite, direction matches authored drive, within damped lag tolerance |
| Clockwork Botanical Garden — Celestial Dial | `orbit_dial`, y, 6 | t=6.0212 s, hour16.2338, rain0, angle +1.26971 rad, speed +0.22173 rad/s | t=12.4212 s, hour18.8422, rain1, angle +2.74002 rad, travel +1.47031 rad, speed +0.22723 rad/s, target +0.22373, error 0.00350 rad/s | same seven checks all true |

#### Camera acceptance in Electron (same solo JSON `camera`, scene ember-valley)

All **8/8 checks true**: orthographicProjection; zoomRangeWiderThan3x (max/min =15.343/3.74 >3); wheelInReducesViewHeight (9.58959→5.39086 m after real pointer wheel input); wheelOutIncreasesViewHeight; zoomClampedToMax (desired 15.3433467 ≤ max 15.3433467*1.001); dragPansTarget moved 1.446 m with real mouse down/move/up; dragKeepsZoom true; dragStaysOrthographic true. Camera reset to default before the solo preview capture. All 13 solo views rendered in orthographic projection. Connected fitted views in §6.2 show all 36 tiles in one frame.

### 6.2 Composed 36-tile groups (`runtime-connected.json`)

**4/4 groups completed, errors [] (0 page/console errors).** Built Electron desktop loaded the real `?world=lab`/`fetchWorldContent` path from a staged copy whose only content override was `environment.json` `world.slots` = group members at the four lab origins and `world.atmosphereFrom` = first group habitat. Each had four saved Curlet fixtures (one per habitat spawn), viewport 960×720, high, focused, adaptive off. Live RAF sampling used 180 callbacks after warm-up (179 recorded intervals); later deterministic checks froze the resident update loop and called the same `PocketWorld.update` directly. Clean full-world fitted screenshots with UI/HUD hidden: [G1.png](../../../reports/production/living-gardens/recovery/connected/G1.png), [G2.png](../../../reports/production/living-gardens/recovery/connected/G2.png), [G3.png](../../../reports/production/living-gardens/recovery/connected/G3.png), [G4.png](../../../reports/production/living-gardens/recovery/connected/G4.png). **The committed evidence is the post-review rerun:** the independent read-only reviewer found that companion labels must be tied to resident agent identities rather than fixed agent indices; the tool now selects agents by home habitat and records `residentAgentsMatchedCells:true`, and every figure below reflects that final JSON and its regenerated PNG captures.

| Group | Tiles / agents / props / waters / rotors | Median FPS | Frame p50 / p95 / p99 ms | GPU p50 / p95 ms | Calls | Triangles | Programs |
|---|---|---:|---|---|---:|---:|---:|
| G1 | 36 / 4 / 138 / 12 / barley_mill 1 | 59.88 | 16.7 / 33.3 / 33.5 | 14.174 / 15.986 | 852 | 5,640,898 | 46 |
| G2 | 36 / 4 / 137 / 12 / orbit_dial 1 | 59.88 | 16.7 / 16.9 / 17.0 | 9.251 / 12.158 | 739 | 2,750,607 | 43 |
| G3 | 36 / 4 / 126 / 12 / orbit_dial 2 | 59.88 | 16.7 / 16.8 / 17.0 | 8.533 / 10.848 | 629 | 2,468,618 | 47 |
| G4 | 36 / 4 / 133 / 12 / orbit_dial+barley_mill | 59.88 | 16.7 / 17.6 / 33.2 | 11.978 / 12.914 | 690 | 3,995,002 | 44 |

- Renderer **world-lab**, 36 resolved tile views, habitats 4×9 =36 each, four saved agents one per habitat spawn, rotors present as authored in G1 (Windmill), G2 (Dial), G3 (two Dials: Alien Lunar + Clockwork), G4 (Dial + Windmill). Shared atmosphere keys loaded from first member (e.g. G2 includes `weatherStart` as well as mist/breeze/weather/night/light). Each group exposes `waterByHabitat` with all four member ids and **four distinct deep water colours** in actual water uniforms: G1 `#304961 #24766a #407db4 #406b62`; G2 `#547cbc #739bb0 #205567 #4c509b`; G3 `#326856 #b94b30 #6390c9 #306d66`; G4 `#4050a2 #304961 #24766a #407db4`.
- **Rendering performance caveat:** short high-tier samples on AMD Radeon 860M, high 960×720 focused. Median ~59.88 FPS all four; occasional missed frames reflected in p95/p99: final run G1 p95 33.3/p99 33.5 ms and G4 p99 33.2 ms while G4 p95 was 17.6 ms (G1–G3 p95 stayed ≤33.3 ms, G2 p99 17.0, G3 p99 17.0); earlier dry runs had p95 ~33 ms on other groups — run-to-run variance. GPU p50 range 8.533–14.174 ms, p95 10.848–15.986 ms, calls 629–852, triangles 2.47M–5.64M, programs 43–47. Not a long soak, not Low/Medium/High matrix, not a packaged/installed run and not a guarantee for other GPUs.

#### Cross-habitat creature navigation (`groups[].crossHabitatNavigation`)

Each group picks the closest pair of its four home observation POIs across different habitats and walks a real `CreatureAgent` with `gatherAt` on its own body route grid; `paused=true` suppresses autonomous choices while steering/physics/animation still run; manual 1/30 s updates presentation false. Result `ok:true` 4/4:

| Group | Route | Planned nav cells (base w.nav) | Actual steps / simulated s | Habitats visited in order | Final distance to target | Still moving / blocked | Static-overlap samples | Final tile owner |
|---|---|---:|---:|---|---:|---|---:|---|
| G1 | Forgotten Hollow → Countryside Waterfall Village | 22 | 1,593 / 53.10 | forgotten-hollow → oasis-ruins-sanctuary → forgotten-hollow → countryside-waterfall-village | 0.059 m | false / true* | 0 | countryside-waterfall-village |
| G2 | Frostland Kingdom → Pastel French Garden | 11 | 244 / 8.13 | frostland-kingdom → pastel-french-garden | 0.084 m | false / false | 0 | pastel-french-garden |
| G3 | Alien Lunar Garden → Clockwork Botanical Garden | 28 | 574 / 19.13 | alien-lunar-garden → clockwork-botanical-garden | 0.053 m | false / false | 0 | clockwork-botanical-garden |
| G4 | Oasis Ruins Sanctuary → Countryside Waterfall Village | 7 | 153 / 5.10 | oasis-ruins-sanctuary → countryside-waterfall-village | 0.094 m | false / false | 0 | countryside-waterfall-village |

Acceptance = path started, crossed at least one habitat seam into target habitat, arrived within 0.3 m, no active path, final tile owner target. G2–G4 took direct short routes. G1's Curlet route made a longer safe detour around obstacles (final run visited 11 distinct tiles, crossed Oasis and back; arrival distance varied 0.033–0.059 m across recovery reruns) and reached its target. **\* Transient approach diagnostic:** in the final committed run G1's `blockedStop` flag was true at the 0.059 m skin-width stop even though `arrived:true`, `stillMoving:false`, `ok:true`, 0 overlap samples and subsequent behavior ran; another rerun arrived 0.033 m with the flag clear. G2–G4 were consistently clear. This is recorded as an observation for future exact-centimetre arrival work (BL-0061), not hidden or treated as a navigation failure. Real player-save/roster behavior was not altered by the fixture; the script proves cross-habitat navigation works.

#### Habitat-specific discoveries (`groups[].habitatDiscoveries`)

Each of the four agents in each group was placed at a reachable POI cell in its own habitat spawn; runtime fixture set each discovery `chance = 1` and forced Brain behavior `explore_object`, then stepped 1/30 s until chosen (adaptive cadence respected; first forced choice took 1–5 frames per agent; most chose on frame 1, G1 Oasis on frame 3 and G3 Ember on frame 5). **16/16 rows passed** (`ok:true` each group): behavior `explore_object`, chosen POI owner = occupied habitat, matched that occupied habitat's recipe, and the local discovery steps were queued as a coda at stack index 0 under the original `explore_object` frame at the top of the stack. The final tool predicate checks that exact order: local frame at index 0, stack length ≥2, and top/last frame is the original `explore_object` steps (`localStepsQueuedBelowBehavior:true`, `localStackIndex:0`; `stackKinds` is `[local_discovery, explore_object]`). Pairs observed in the final run: G1 Forgotten→`hush_veiled_falls.sw.observe` (hearth+mushroom), Oasis→`jade_sun_archive.c.observe` (temple+ruin), Countryside→`mill_flour_mill.c.observe` (barley_mill), Fantasy Tea→`matcha_tasting_pavilion.c.observe` (spring+pavilion); G2 Frostland→`rime_ice_palace.se.observe` (aurora_keep+ice), Pastel→`rose_rosewater_falls.sw.observe` (garland_arch+flower), Golden Oasis→`dune_split_mesa.c.observe` (canyon), Enchanted→`dusk_moonbeam_bridge.nw.observe` (mushroom+lantern); G3 Mossy→`fern_sun_shrine.c.observe` (temple+lantern), Ember→`forge_molten_falls.se.observe` (hearth+crystal), Alien→`luna_observatory.c.observe` (orbit_dial), Clockwork→`brass_brass_sundial.w.observe` (palm_house+orbit_dial); G4 Crystal→`geode_geode_wall.c.observe` (crystal), Forgotten→`hush_ruined_gate.sw.observe` (hearth+mushroom), Oasis→`jade_sun_archive.c.observe` (temple+ruin), Countryside→`mill_flour_mill.c.observe` (barley_mill). Tags per habitat are in runtime/static JSON. Controlled chance/forced behavior is a pipeline proof, not natural frequency.

#### Cross-seam companion interaction (`groups[].crossSeamCompanions`)

In each group the tool finds the first adjacent walkable nav cells straddling a habitat seam, then selects the **two resident agents whose home-habitat prefixes own those two cells** (never fixed agent indices). It teleports the lead resident to the first cell and the answer resident to the second; the final JSON records `leadAgent`, `answerAgent`, their home prefixes, `leadHabitat`/`answerHabitat` from cell ownership and `residentAgentsMatchedCells:true` (all consistent 4/4). Runtime fixture woke both, set energy 1 / rest bias lower than tail-chase bias, cleared reaction cooldowns/context, set greet trigger chance 1 and company chance 1, then called the world's friend-sense path once and advanced 1/30 s steps until the duet appeared. **4/4 groups true:** lead greeted immediately (`brain.current.id === greet_friend`), answer replied, `living.play === 1` (settle 0), both still focused on `greet_friend` with the authored company play steps queued beneath the greeting (leadQueued/answerQueued true). Final lead/answer pairs (agent ids `home:curlet-1` matched to cell owners): G1 `forgotten-hollow:curlet-1` / `countryside-waterfall-village:curlet-1` — Forgotten/Countryside, first duet after 19 steps ≈0.63 s; G2 `frostland-kingdom:curlet-1` / `pastel-french-garden:curlet-1` — Frostland/Pastel, 19 steps ≈0.63 s; G3 `mossy-sanctuary:curlet-1` / `alien-lunar-garden:curlet-1` — Mossy/Alien Lunar, 18 steps ≈0.60 s; G4 `crystal-cavern:curlet-1` / `oasis-ruins-sanctuary:curlet-1` — Crystal/Oasis Ruins, 10 steps ≈0.33 s. All other counters remained 0. Controlled deterministic fixture: proves cross-habitat social pipeline, interrupt/priority logic is covered by the Brain unit test in the 33; not natural-frequency/balance/soak evidence.

## 7. Deviations / limits vs Astra's reported baseline

- **Tests:** reported "all 1,472 passed"; recovery baseline observed 1,471 passed +1 failed (stale manifest after recovering untracked evidence into the checkpoint). Fixed generated manifest only; final 1,489/1,489 pass after adding 17 integration tests. No original assertion weakened; existing tests touched by Astra (breeze/gladeLight/weatherMoments/sunShafts/sunbloom/contentLocalization) were reviewed and retained as valid opt-in/count updates for 13 new gardens, not loosened.
- **Build:** reported passed; independently verified exit0. Only pre-existing chunk-size informational warning.
- **Catalogs:** reported passed; verified 1,766 keys ×27 catalogs per locale, both 100%, 0 unused/hardcoded. Human Thai not claimed.
- **Physics:** reported 16 passed; verified 16/16 PASS.
- **Combined 36-tile views:** reported "still being checked when usage limit reached"; now fully checked statically (4 groups, 36 tiles each, seams/elevation/nav/A* routes/warnings) and in built Electron runtime (all four fitted screenshots, 0 errors, cross-habitat navigation, discoveries, companions, water/atmosphere, bounded perf).
- **Navigation warnings:** reported some remained documented/unresolved; verified and documented precisely in [KNOWN_ISSUES](KNOWN_ISSUES.md)/BL-0061/BL-0062. No collision boundary removed; no substantial redesign invented. Only the stale generated manifest and new test/tool typing were altered; production content after checkpoint was not changed in recovery except metadata use entry in `content/skills.json` (skill evidence).
- **"Creature discoveries updated to follow occupied habitat":** verified by static/runtime tests above; no defect found.
- **Windmill/clockwork dial under changing weather:** verified independently for both; both `ok:true` with actual angle travel, speed change, rain ramp.
- **Existing habitats:** all 121 test files including previous habitat/regression/localization/persistence/physics suites pass; no old content files modified by recovery. Pre-existing untracked assets left untouched.

## 8. Skills actually used

- **`pocket-biomes-techniques`** (project skill at `.claude/skills/pocket-biomes-techniques/SKILL.md`): read before touching rendering/technique metadata. Applied by searching/reviewing the Technique Library records relevant to the recovered work (`world-space-terrain-finishes` v2 garden palette remaps, `shared-wind-field` v3 rotor wind grouping, `moving-lake-cells` v2 luminous water, `friend-greeting-exchange` v2 company response) and preserving their `trial` status/evidence rather than promoting them to validated. No skill script exists/ran. Evidence: the records themselves, ADR 0071, recovery docs; our added `threejs-visual-validation` use is in `content/skills.json` and generated `bible/13` row.
- **`environment-composition`** (project skill at `.agents/skills/environment-composition/SKILL.md`): read/consulted for multi-tile composition, focal/negative-space and occlusion vocabulary when reviewing the recovery screenshots/static warnings. Its placement helper/composition lab candidates were **not** run and no composition was redesigned; it is not claimed as a changed-art pass. Its principles informed reporting distinct silhouettes/open nav space/tree crown overlap as advisory for human review.
- **`threejs-visual-validation`** (available skill loaded with the skill tool during recovery): applied its fixed-manifest and quantitative-measurement philosophy — reproducible built runtime captures at fixed 960×720 high/focused, renderer calls/triangles/GPU timer and CPU frame intervals recorded, zero-error regression evidence, explicit known-compromise/limitation section. Not the full protocol: no clay/single-sided layer isolation, per-layer diagnostic mosaic, sub-pixel flicker sweep, multi-orbit/seed sweep, or region/contrast/glow metric scripts. Recorded the real use in `content/skills.json` → `skills.threejs-visual-validation.uses` (task "Recover and validate the thirteen provisional Living gardens and their four 36-tile compositions in the built Electron runtime", implementation `tools/living-gardens/validate-runtime.mjs`, `tools/living-gardens/validate-static.ts`, `tests/livingGardens.test.ts`, evidence recovery JSON/PNGs, result explicitly states no clay/per-layer/flicker/full soak and human review pending); `npm run bible:sync` refreshed `bible/13-hybrid-pipeline-and-skills.md`; `skills:verify` passed. No third-party or skill script was installed/executed in this recovery. `computer-use` was not used.

## 9. Evidence index / preview locations

- **Astra's preserved handoff previews/measurements** (tracked in recovery checkpoint, unmodified): [gardens.jpg](../../../reports/production/living-gardens/gardens.jpg) — 13-garden contact sheet; [weather.jpg](../../../reports/production/living-gardens/weather.jpg) — morning vs evening-rain Countryside and afternoon vs evening-rain Clockwork; [companions.jpg](../../../reports/production/living-gardens/companions.jpg) — play invitation, settling together, cursor/touch frames; [connected.jpg](../../../reports/production/living-gardens/connected.jpg) — four 36-tile connected views; [runtime.json](../../../reports/production/living-gardens/runtime.json) — Astra's gallery/weather/companion/desktop/connected measurements.
- **Recovery evidence root:** [reports/production/living-gardens/recovery/](../../../reports/production/living-gardens/recovery/) — [static-validation.json](../../../reports/production/living-gardens/recovery/static-validation.json); [runtime-solo.json](../../../reports/production/living-gardens/recovery/runtime-solo.json); [runtime-connected.json](../../../reports/production/living-gardens/recovery/runtime-connected.json); [solo/](../../../reports/production/living-gardens/recovery/solo/) (13 clean 960×720 PNGs named by scene id); [weather/](../../../reports/production/living-gardens/recovery/weather/) (2 rain captures); [connected/](../../../reports/production/living-gardens/recovery/connected/) ([G1](../../../reports/production/living-gardens/recovery/connected/G1.png), [G2](../../../reports/production/living-gardens/recovery/connected/G2.png), [G3](../../../reports/production/living-gardens/recovery/connected/G3.png), [G4](../../../reports/production/living-gardens/recovery/connected/G4.png) full-world fitted).
- **Static evidence totals:** 13 solo gardens and 4 groups of 36 tiles; **240 adjacent-tile seams** analysed (60 per group), each seam sampled at 20 positions along its span on both sides (4,800 paired physical samples; 4,480 non-water used for height comparison +320 water/bank samples classified and skipped), 24 static A* habitat pairs (6 per group) all successful, 0 height mismatches. **Runtime captures:** 13 solo PNGs +4 connected fitted PNGs +2 weather PNGs =19 recovery PNGs; 13 solo launches (camera scenario in Ember, rotor scenarios in Countryside + Clockwork) and 4 connected launches each evaluated navigation + discovery + companion plus live performance. All error arrays empty.

*This file reports what actually ran on the recovered final state. Plans, copied commands and teammate/earlier-agent claims are not presented as evidence; where evidence is bounded or human approval is required it is stated explicitly.*
