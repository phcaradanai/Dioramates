# Habitat 02 — Sakura Retreat · production, validation & learning report

Date: 2026-12-15 (Asia/Bangkok) · Branch: `feat/habitat-02-sakura-retreat` (worktree `C:\Users\phcar\Dioramates-worktrees\sakura-h02`) · Base: local `main` @ `e7bcc26e`.
**Status: PROVISIONAL — technical validation complete; no human art approval has been given. Nothing in `approved/` was added or edited.** This report and its evidence are local/review material; no public deployment is implied.

## 1. What was delivered

| Area | Result | Evidence |
|---|---|---|
| Habitat 02 scene | `content/scenes/sakura-retreat.json`: exactly **nine** reusable modular tiles in 3×3 row-major order; third registered runtime scene, **not** a 19th collection-gacha habitat | `src/core/content.ts`, `electron/main.cjs`, scene file, `tests/sakuraRetreat.test.ts` |
| Nine tiles | `sakura_grove` (meadow), `bamboo_spring` (spring_source), `sakura_pavilion` (meadow) / `lantern_garden` (meadow), `vermilion_crossing` (stream_straight), `peaceful_meadow` (meadow) / `zen_garden` (meadow), `koi_pond` (pond_inlet), `cozy_retreat` (meadow) | scene JSON; 12/12 seams valid; all 3 water types valid in 4 rotations; each tile also resolves/builds alone |
| Terrain/physics/nav | Reused existing bases, 2 m tiles, slots/pivots, colliders, nav cells, water chain, bridges; **no renderer/physics/nav migration** | `tests/sakuraRetreat.test.ts`; validator; existing physics suite |
| New reusable props | **11** Blender 5.3-authored, reusable designer-toy GLBs (sources `.blend` local-only; runtime GLBs under `public/assets/environment/sakura/`): `sakura_pavilion` (17,108 tris), `bamboo_spring` (15,168), `bamboo_cluster` (17,152), `stone_lantern` (9,656), `vermilion_bridge` (7,500), `koi_pond_life` (10,448), `sakura_blossom_cluster` (12,040), `sakura_moss_mound` (3,348), `sakura_garden_rocks` (2,416), `zen_sand_garden` (34,736), `cozy_tea_hut` (20,016) | `tools/assets/build_sakura_retreat_props.py`, `tools/assets/build_sakura_landmarks.py`, `reports/sakura-retreat/blender-qa/` |
| Materials/palette | +**17** palette colours (161 total, **0** OKLCH outliers) and +**18** materials (vermilion/coral/slate/plaster/bamboo/basin stone/zen sand/koi/basin water); `snowCatch` on 14 new outdoor architectural/stone/bamboo/sand materials; warm `lantern_globe` reused for lantern paper/pavilion/tea-hut glow | `content/palette.json`, `content/materials.json`, `npm run validate` |
| Owner trees | **15** owner trees inspected/registered (10 existing + 5 new: crystal, frozen, molten, streampunk, tropiary); **zero generated Sakura trees**; hero `sakura_retreat_tree` = owner `tree_sakura_v1.glb` via tree_v3 runtime/blend; **4** small accents `sakura_ornamental_tree` = uniform-scale derivative of owner `tree_v3.runtime.glb`; generated `sakura_blossom_tree` removed | `reports/trees/OWNER-TREE-LIBRARY-2026-12-15.md`, `owner-tree-contact-sheet.jpg` (15 raw-model renders), `tools/trees/sakura_ornamental.mjs`, scene `treeSelection[]`, ADR 0035 |
| Skill admission | Registry **65** skills (from 64; `blender-skills` upgraded to v2.0.0, new `blender-interchange-qa` used 11/11); **pixelmatch** ISC vendored tool + wrapper + tests; first-party learning skill `.agents/skills/continuous-technique-learning/` | `docs/learning/ADMISSION-GATE-2026-12-15.md`, `tools/visual/pixelmatch/`, `tests/pixelDiff.test.ts`, `reports/sakura-retreat/interchange-qa.json` |
| Technique learning | 48/48 local videos indexed/analyzed; 3 Trial + 2 Studied technique records added (**32** techniques total, 5 validated still the pre-existing five); 1 new research log entry; 48 contact sheets/692 frames local | `reports/learning/technic/{video-index.json,ANALYSIS.md,technique-matrix.md,BACKLOG.md,README.md}` |
| Documentation/decisions | ADR 0034 (Sakura), 0035 (owner tree reuse), 0036 (learning + admission); Bible sync; Integration Status; owner-tree library; this report | `bible/decisions/0034…0036`, `docs/consolidation/2026-12-15-sakura-and-learning.md`, `INTEGRATION-STATUS.md`, `RECOVERY.md` |

Visual review aids (all composited from real captures, not mock-ups): [concept vs Studio](visual/concept-vs-studio-day.jpg) · [multi-angle + weather](visual/multi-angle-weather.jpg) · [11 props × 6-view Blender QA](visual/props-multi-angle-qa.jpg) · Studio shots `studio-shots/studio-sakura-{day,front,side,top,nav-colliders,scale,snow,rain}.png` · Desktop `desktop/desktop-*.png` · Per-asset Blender sheets `blender-qa/<id>-angles.png`.
**Publishing note:** the workspace holds all of these full-resolution files/QA renders locally for review; the lightweight snapshot includes the markdown reports, selected JSON metrics and only the compact review sheets (`visual/concept-vs-studio-day.jpg`, `visual/multi-angle-weather.jpg`, `../trees/owner-tree-contact-sheet.jpg`). Full-resolution Studio PNGs, the prop multi-angle sheet, per-asset Blender QA sheets, Desktop screenshots, raw owner sources/derivatives and `.blend` sources are local-only/restored via manifest.

## 2. Nine modular tiles & composition

All nine tiles use existing `meadow`/`spring_source`/`stream_straight`/`pond_inlet` bases and the same shared environment, water, weather, scale and navigation. The two textures of composition are: (a) nine **distinct tile ids** that can be moved/reused independently and are globally unique for saves, and (b) **passable anchorless new flora/rocks** at corners while hero props sit at `c` with authored colliders and clear approach corridors. This avoided the first-pass problem where legacy `rock_cluster`/`bush_round` anchors created unreachable POIs and corner colliders split navigation into five islands.

| Tile (id / type) | Hero & dressing (final) |
|---|---|
| A1 `sakura_grove` / meadow | Owner hero `sakura_retreat_tree` at slot scale 0.90 (placed 3.06 m); mossy boulder pair; 3 pink blossom clusters/moss mounds; cream stepping stones; grass scatter |
| A2 `bamboo_spring` / spring_source | `bamboo_spring` basin + flowing spout; 3 passable `bamboo_cluster` clumps; west-bank mossy boulders; moss & blossom cluster; linked stream flows south |
| A3 `sakura_pavilion` / meadow | `sakura_pavilion` (vermilion/slate, plinth + deck + steps + railings + plaster back); 1 owner-Sakura accent; blossom clusters/moss; stepping stones |
| B1 `lantern_garden` / meadow | `stone_lantern` (warm paper glow); 1 owner-Sakura accent; mossy boulder pair; moss/blossom clusters; stepping stones |
| B2 `vermilion_crossing` / stream_straight | `vermilion_bridge` exact walkable-deck contract (1.36 m span, 0.84 m deck, 0.025→0.125 arch, rail 0.36); 2 owner-Sakura accents on NW/NE banks; moss/blossom clusters; water flows under dry deck |
| B3 `peaceful_meadow` / meadow | Open centre; low pink blossom cluster top-right (like concept), moss mounds, stepping stones, flower-free light scatter |
| C1 `zen_garden` / meadow | `zen_sand_garden` (cream raked pad + 2 boulders + moss/leaf tufts); moss/blossom at corners; no small tree so rake reads |
| C2 `koi_pond` / pond_inlet | `koi_pond_life` on water (2 white/orange koi, lily pads + lily, ripples); 3 mossy boulder clusters on west/south shore; blossom clusters; stream enters from north |
| C3 `cozy_retreat` / meadow | `cozy_tea_hut` (honey deck/posts, coral gable roof, cream cushion/bolster, glowing hanging paper lantern); moss/blossom clusters; stepping stones; no small tree so roof reads |

Composition note: scatterDensity was reduced 0.58→0.48 and ornamental accents 7→4 after the first Studio capture showed small tree canopies hiding the pavilion/bridge/hut. The final [concept comparison](visual/concept-vs-studio-day.jpg) shows all nine concepts legible: hero sakura, bamboo spring/basin, pavilion, lantern, red bridge, meadow, raked zen sand, koi pond with lily, cozy tea hut.

## 3. Owner tree policy compliance (ADR 0035)

- All **15** raw owner tree models were inspected from actual renders (not only reference art): 10 previously registered + 5 new owner GLBs (`tree_crystal_v1`, `tree_frozen_v1`, `tree_molten_v1`, `tree_streampunk_v1`, `tree_tropiary_v1`, each 75–84 MiB, 1.48–1.50M tris, 1 material, 3×4096² PBR maps, no skin/animation). Raw files were copied byte-identically to the task worktree; SHA-256 all re-hashed and match `tools/trees/sources.json`. Raw owner models were not modified.
- New derivatives use the existing `prep.mjs` budgets (120k tris, 2048 textures, ~10.6–11.8 MiB runtime) and are mesh-only provisional objects with measured root-footprint colliders and 12 motion anchors; they are registered in `content/objects.json` with thematic habitat metadata only (no rarity/approval change). Studio catalog/preview/e2e counts updated 10→15; `tests/hybrid.test.ts` / `tests/collection-library.test.ts` pass.
- **Sakura:** no tree geometry was authored. Hero = owner Sakura via existing tree_v3 blend (impostor + owner runtime); four accents = uniform root-scale owner-derivative at 1.16 m (`sakura_ornamental_tree`, category `decor`, trunk-only collider, petal emission). The generated `sakura_blossom_tree` was removed (GLB, blend, QA sheets, builder function, object entry). Low blossom clusters/moss are flora props, not tree substitutes.
- **Recorded per habitat:** `SceneSchema.treeSelection[]` in `forest-glade`, `moonbell-springs`, `sakura-retreat` (schema regenerated). Forest keeps `hybrid_tree_v3`; Moonbell records `whisperwood_pine` (owner pine via tree_v4) and the documented missing-owner placeholder `placeholder_moonbell_tree` (no owner Moonbell Tree among the 15; reported, not generated); Sakura records hero + accents.
- Contact sheet: [owner-tree-contact-sheet.jpg](../trees/owner-tree-contact-sheet.jpg) (5×3, 2760×2158, real Workbench renders of all 15 raw models). Full tables/hashes/future habitat mapping: [OWNER-TREE-LIBRARY-2026-12-15.md](../trees/OWNER-TREE-LIBRARY-2026-12-15.md).
- Owner directive persisted in `AGENTS.md` → **Mandatory Tree Asset Reuse Policy**.

## 4. Visual review loop — what was inspected, what changed, gaps that remain

1. **Concept analysis** (`Sakura-Retreat-concept.png`, tracked under `assets/concepts/habitats/h02-sakura-retreat/`, local-only by publishing policy; SHA-256 `697d47e7…11000`): 3×3 pastel clay garden; big rounded pink sakura; bamboo spout/stone basin; vermilion pavilion with slate hip roof + coral finials; warm stone lantern with glowing paper; red arched bridge over turquoise stream; cove koi pond with lilies/ring stones; cream raked zen sand with two boulders; coral-roof tea hut with cream cushion/hanging lantern. Read as mood/composition target, not literal blueprint.
2. **Blockout → builder → Blender 6-view QA** per asset; defects found and fixed during iteration: self-overlap/z-fighting on bridge/pavilion/bamboo/lantern/first blossom petals; moss coplanar embed planes; roof board see-through gaps on tea hut (two coral underlay beds added); generated tree removed per policy. Final: **11/11 props pass `blender-asset-qa` game profile with 0 errors / 0 warnings**; clean-process `blender-interchange-qa` **11/11 pass**.
3. **First Studio capture** (7 ornamental accents, scatter 0.58) was reviewed against concept: too much pink canopy covered the pavilion/bridge/bamboo basin/zen sand; tri budget high (~5.37M Studio diagnostic). Changes: ornaments 7→4, hero slot scale 0.90, scatter 0.48, Peaceful Meadow tree→blossom cluster, Zen/Cozy kept tree-free, moss/blossom tuned; recaptured at 1440×1080. Current Studio day: **60 fps · 15.2 ms · 1,521 calls · 4.03M tris** (built-in diagnostic; read differently from Desktop selftest below).
4. **Weather/season trial (from V43/V48 learning):** enabled `snowCatch` on 14 new outdoor materials + reused `lantern_globe`. Studio Winter/Snow (`studio-sakura-snow.png`): snow 100%, packed 8–9%, visible white accumulation on roofs, lantern, stone, sand, bamboo and trees; warm lantern glow reads at dusk/night. Rain preview also captured (`studio-sakura-rain.png`). No content/environment file was saved by these Studio previews.
5. **Desktop runtime:** packaged app selftests ran on real Electron 45.7.0 with isolated `PB_USER_DATA`; real player saves verified byte/time-unchanged (`save.json` SHA `2D00D9D7…A6F`, `settings.json` SHA `98148D87…369`, mtimes 2026-12-13 as before). Note: selftest windows display the first-run welcome card in the screenshot even with an onboarded save copy; the diorama is visible behind it and performance is measured on the live world. Visual review therefore uses full-resolution Studio captures; Desktop evidence is runtime/perf + packaged-exe proof.

**Honest visual gaps vs concept** (provisional pending human review):
- Runtime uses the shared elevated isometric Studio camera and global lighting/palette (per-scene light overrides do not exist); concept is flat orthographic cream-background studio. Tile caps remain the shared bright meadow green/brown soil rather than concept's sage/muted bases.
- Owner hero Sakura is much wider/denser than the concept's compact blossom tree; even at 3.06 m placed height its canopy spans ~3.3 m and overlaps the bamboo tile above. It is owner-supplied and cannot be redesigned; alternative tree not used.
- Props are simplified designer-toy interpretations, not literal copies: pavilion roof is a single soft hipped dome with ribs/coral finials rather than layered individual curved grey tiles; cozy hut is a gable with coral boards (not a single lean-to) and front cushion/lantern are mostly seen from front/side views; koi pond has boulder clusters on west/south rather than a full continuous stone ring; moss/blossom clusters are rounder/simpler than concept flowers.
- Pink accents are still abundant around Pavilion/Crossing; scatter grass is the shared system, not concept's sparse stylized tufts. Water uses shared cyan→blue gradient (concept leans emerald/teal); no planar reflection (backlog).
- No human visual sign-off has occurred; `approved/`/`art status` untouched.

## 5. Validation evidence

### Content / physics / navigation
- `npm run validate`: **0 errors, 36 warnings** (all 36 are pre-existing generic skill-usage warnings; **0 scene/nav/palette/scale warnings for Sakura**); palette 161 colours / 0 outliers; 9 tiles; 12 connections; 0 bad connections.
- `tests/sakuraRetreat.test.ts` (**8 tests**): scene registration & provisional meta; 9 tile ids/types/order & solo reuse; validation + single nav component + reachable POIs; water tile 4-rotation validity + east-west rotated chain; continuous water A2→B2→C2 + dry arched deck; **real creature route** from Lantern Garden over Vermilion Crossing to Peaceful Meadow and into Cozy Retreat rest anchor (stepping on bridge, rising >8 cm, never entering water/static colliders); koi-pond water-wall rejection + solid/passable collider classification; GLB load/material coverage/owner-tree representation invariants (swap to fidelity mesh leaves colliders/nav unchanged).
- `npm run production:smoke`: **PASS** (health: skillIntegrity true, no missing agent skills, Blender 5.3 detected; asset toolchain; physics **16/16**).
- `npm run check`: **PASS — 60 test files / 693 tests**, typecheck, validate, format, schemas, Bible, skill verify. Baseline was 58 files/679 tests; +`pixelDiff` (5), +`sakuraRetreat` (8), +tree registry tests (+1 hybrid +1 collection etc. on existing files) → 693. `npm run skills:verify`: **65 registered skills match** `.claude/skills` (hashes, licences, nothing unregistered). `npm run build`: **pass**.
- **Owner-tree tests:** `tests/hybrid.test.ts` 14/14; `tests/collection-library.test.ts` 11/11; full suite green after tree registry + Bible sync.

### Asset QA
| Gate | Result | Evidence |
|---|---|---|
| Blender game-profile QA (in-process mesh) | **11/11 pass, 0 errors, 0 warnings** | `blender-qa/blender-build-report.json` (9 props), `blender-build-report.landmarks.json` (zen/hut), `*-angles.png` 6-view sheets |
| `blender-interchange-qa` clean-process re-import | **11/11 pass**; exact tris, dims within 1.5%, UVs + materials present, 0 errors | `interchange-qa.json`, `tools/evidence/sakura-interchange-qa.mjs` |
| GLB budget | 11 GLBs 81 KB–1.31 MB each; **5,675,576 B (5.41 MiB) total**, 149,588 tris total; each ≤10 MiB lightweight limit; all export glTF v2 with `COLOR_0`+`TEXCOORD_0` | `reports/sakura-retreat/blender-qa/`, `interchange-qa.json` |
| Studio browser health | 0 captured console/runtime errors across day/nav/scale/snow/rain captures; 8 PNG captures 1440×1080 | `studio-shots/studio-report.json` |
| pixelmatch tool | selftest 100/4096 changed vs identical 0; tests 5/5 | `reports/tools/pixel-diff-selftest*.json`, `tests/pixelDiff.test.ts` |

### Performance (packaged Desktop selftest, isolated profile, diorama framing, 1440×1080 display 460×430 window)
| Run (all `--scene=sakura-retreat`, clear unless noted) | fps | frame ms | GPU ms | draw calls | tris | mem MB | CPU % |
|---|---:|---:|---:|---:|---:|---:|---:|
| eco, active (onboarded copy, 6 s) | **25.12** | 138.74 | 84.97 | 388.8 | 1,007,905 | 1,154.6 | — |
| eco, active (all-tier run) | **22.92** | 80.20 | 8.03 | 388.5 | 1,007,838 | 1,287.2 | 2.47 |
| low, active | **29.90** | 4.64 | 5.65 | 751.0 | 1,996,260 | 1,197.0 | 2.90 |
| medium, active | **59.80** | 4.97 | 6.49 | 753.0 | 2,000,486 | 1,232.7 | 5.21 |
| high, active | **59.82** | 4.81 | 6.34 | 754.0 | 2,003,002 | 1,238.4 | 5.03 |
| medium, snow (winter, 20:30) | **59.82** | 5.03 | 7.97 | 733.6 | 2,023,002 | 1,236.2 | — |
| medium, onboarded copy | **59.82** | 5.11 | 7.91 | 751.2 | 2,001,718 | 1,167.1 | — |
| **portable exe**, medium clear (final build 497,301,600 B) | **59.83** | 4.89 | 5.88 | 753.0 | 2,001,744 | 1,233.6 | 4.97 |

- **Medium/high/snow/portable meet ~60 fps** at the diorama framing; snow adds ~8 ms GPU but still ~59.8 fps. Memory ~1.15–1.29 GB total Electron process tree (above prior budget notes; reported, not hidden).
- **Eco and low do NOT hold 60 fps** on Sakura at this framing (eco 22.9–25.1 fps with GPU ms 85 in the focused run; low 29.9 fps). Eco-tier underperformance is a known pre-existing project issue (e2e playtest eco ~15 fps on earlier scenes); H02 adds load and is not claimed to fix it. No adaptive-quality or content values were hacked to hide this. Further work: reduce ornamental/tree load on low tiers or profile eco scaling as a separate owner task.
- Raw meshes: 11 new props total **149,588 tris**; owner hero 120k runtime; 4 ornamental accents 480k; scatter/instances dominate the rest. Studio reports 4.03M tris because its editor/diagnostic pass includes more than the Desktop selftest main count; both numbers are reported as measured by their own tools.
- Files: `desktop/selftest-*.json`, `desktop/desktop-*.png`, portable exe `release/PocketBiomes-0.1.0-mvp2-x64.exe` (local build artifact, not tracked).

## 6. Skill admission + continuous learning (details in linked docs)

- **Admission gate:** read-only research across provided repos + additional OSS candidates; 13 named capabilities all exist upstream (none fabricated). Admitted: `blender-interchange-qa` (via EL4CTEO v2.0.0 pin bump, MIT, actually executed 11/11) and `mapbox/pixelmatch` v8.0.0 (ISC, vendored byte-identical, wrapper + tests + selftest). Rejected/deferred with reasons: `img2threejs` (paid Tripo/`npx @latest`/generated geometry), `concept-target-visual-gate` (prose-only/policy conflicts), `blender-iterative-refinement` (Bun/MCP/Rust, 5.2), `threejs-aaa-vfx-builder` (r184/bloom mismatch), `threejs-qa-release` (missing deps/hooks), `blender-weather-fx` (not needed), already-installed emilio tools (duplicate/weaker), etc. Full table: `docs/learning/ADMISSION-GATE-2026-12-15.md`.
- **Registry:** 65 skills / 7 sources; `skillsUsed=39`; 0 `validated` (no controlled benchmark claimed). Real uses recorded for `blender-asset-qa` (Sakura QA) and `blender-interchange-qa` (Sakura interchange). `.agents/skills` mirrors synced for changed text skills; technical-artist allowlists updated live/quality-first/balanced (+checksum); `production:health` passes.
- **Learning run:** 48/48 MP4s indexed by SHA-256 (unique), 692 keyframes, 48 contact sheets, 48 local audio tracks, 0 embedded subtitles; **audio transcription blocked** (no authorised local ASR; no cloud/paid API) — no narration claims. All 48 annotated (`analyzed` 18, `analyzed-archive` 23, `analyzed-archive-noise` 7). P0/P1 inspected by lead; P2/P3 by dedicated analyst. Second index run proved incremental reuse (48 unchanged/reused/0 extracted).
- **Technique Library:** +3 Trial (`layered-waterfall-sheet`, `modular-kit-diorama-composition`, `owner-material-snow-catch`) +2 Studied (`stylized-planar-reflection`, `telegraphed-anticipation-hold-feedback`); 32 techniques, 20 research sources. Already-implemented systems were not recreated (water presets/depth/foam, instanced vegetation, ground bake, weather accumulation). P1/P3 feedback/combat ideas are backlog only; no unrelated gameplay features added. V02 idle-economy maths routed to economy owner as backlog; tiny digits flagged.
- **Applied learning to Sakura:** layered waterfall at bamboo spring (existing shader + authored asset), modular kit composition (nine tiles + shared environment), winter/snow material opt-in verified in Studio; pixelmatch tool available for future fixed-camera before/after diffs.

## 7. Known limits, blockers and what is not claimed

1. **No human approval** of any Sakura art, tree derivative, material or technique; everything remains `provisional`/`trial`/`studied`. No `approved/` changes.
2. **Audio narration not transcribed** (blocked); visual observations only; captions on many reels are fragments (quoted with `…`), motion/timing claims limited by ~2–5 s sampling; some tiny digits/steps not captured (flagged by analyst).
3. **Eco/low desktop tiers below 60 fps** on Sakura at diorama framing (see table); medium/high/snow/portable ~59.8 fps. Memory ~1.2 GB. Studio diagnostic counts differ from Desktop selftest (both reported).
4. **Desktop selftest screenshots show first-run welcome card** over the diorama even with onboarded save copy; clean visual review uses Studio captures; no claim of Desktop onboarding-flow testing beyond the selftest.
5. **Not implemented:** planar water reflections, hail/fog/heat/rainbow weather layers, per-scene lighting/palette overrides, full procedural runtime generator, P1 progression/dialogue/store/mining/spin systems, any combat. Moonbell untouched; `placeholder_moonbell_tree` remains a documented gap; pre-existing Studio `takeDisk`/HMR scene-reset bug not bundled.
6. **Publishing:** local task branch merged to local `main` at `914a8787` (plus owner raw-tree tracking `6033e73f`); final docs/manifest commits follow. `npm run repo:publish` dry-run **PASS** (exit 0, no push): **1,761 project files / 185.52 MiB** (target <200 MiB; max file 9.93 MiB), secret scan PASS 0 blockers (369 pre-existing local-path/email warnings), 0 forbidden/LFS/unclassified; `assets:verify` **1,585/1,585 required valid**. **No push was performed** — public publication requires fresh explicit owner confirmation (`--push --authorized --confirm-public`); `origin/main` remains P4. Raw owner GLBs (now 15), large runtime derivatives, full-res renders and `.blend` sources remain local-only/restored via manifest; full local history is never pushed.
7. **Skill pin-bump caveat:** EL4 v2.0.0 changed incumbent skill bodies/scripts; historical uses preserved, but changed scripts were not all re-read/re-benchmarked in this task. `blender-interchange-qa` is used on static prop GLBs; animated vertex-trajectory mode was not exercised.

## 8. Reproduce / inspect

```powershell
# from the task worktree
npm run check                    # 60 files / 693 tests + typecheck/validate/format/schemas/Bible/skills
npm run build
npm run production:smoke         # health + asset toolchain + physics 16/16
npm run validate                 # 0 errors; Sakura scene 0 warnings
node tools/evidence/sakura-interchange-qa.mjs   # 11/11 (needs Blender 5.3)
node tools/evidence/sakura-studio.mjs --port 5181   # Studio captures + browser error check (Vite + ego-browser)
node tools/evidence/sakura-visual-sheet.py      # Pillow review sheets
# packaged desktop selftest (isolated profile; never point PB_USER_DATA at the real profile)
release\win-unpacked\Pocket Biomes.exe --selftest=4 --tiers=medium --phases=active --weather=clear --scene=sakura-retreat --framing=diorama --out=reports\sakura-retreat\desktop\selftest.json --shots=reports\sakura-retreat\desktop
# incremental video index (48 unchanged on rerun)
node tools/learning/technic-index.mjs --no-extract
```

Recovery: pre-task checkpoint `C:\Users\phcar\Dioramates-recovery\20261215-final-postpublication-final` (12.44 GB, verified); this task’s evidence/raw clones/frames/audio local under `C:\Users\phcar\Dioramates-recovery\20261215-1500-sakura-research` and `20261215-1600-video-learning`; owner-tree raw renders under `20261215-1520-tree-contact`; tool selftest under `20261215-1600-tool-selftest`.
