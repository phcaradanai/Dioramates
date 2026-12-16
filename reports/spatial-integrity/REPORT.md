# Spatial integrity & world scale — implementation and evidence report

Date: 2026-12-16 · Originally developed on `feat/spatial-integrity` from `main` `0b8d0614`; **technically integrated into `main` at `982c2ff1` by the 2026-12-16 production-baseline consolidation (publishing-policy follow-up `16469875`)**.
Owner: implementation agent; **technical integration is not art approval — human owner approval pending**. All art/layout
corrections are **provisional** and the seven candidates remain `candidate — pending human approval`; `approved/`, `assets/golden/` and user saves were not touched.

## 1. Result

One shared placement and validation architecture now drives Studio editing, the desktop world, creature navigation
and collision, and future decoration placement. It covers ground anchoring, per-asset spatial metadata, category
policies, deterministic auto-fix with undo/redo, Studio Spatial Inspector, Scale Inspector and world-scale targets.
All seven registered habitats pass spatial validation with **0 errors / 0 warnings**; the connected 36-tile world
validates with **0 errors / 0 warnings**. Corrected layouts are stored as seven review candidates in `candidates/`
(status `candidate`, prefix `20261216-092034-spatial-integrity-and-world-scale-*`) while the working scene files
remain provisional.

**Honest visual status:** independent visual QA (`visual-qa-reviewer`) failed because its configured provider
returned `usage_limit_reached` (fallback off, no paid fallback). Matched before/after captures and automated Studio
checks exist, but subjective visual acceptance is explicitly left to the owner — see `VISUAL-REVIEW.md`.

## 2. Preparation actually performed

- Read `AGENTS.md`, `bible/README.md`, relevant Bible chapters (tiles/world scale, placement/toolchain, decisions
  index), existing ADRs, `docs/consolidation/INTEGRATION-STATUS.md`, existing object/tile/nav/physics/Studio editing
  code, and the Rapier-based `PhysicalLayout`/`NavGrid`/terrain elevation path (`src/core/tiles.ts`,
  `src/core/physical.ts`, `src/core/nav.ts`, `src/world/world.ts`, `src/studio/viewport.ts`).
- Inspected the owner tree library (`assets/models_mesh/trees/`, `tools/trees/sources.json`) and reused its runtime
  GLBs. No raw owner tree GLB was modified (`git status --short assets/models_mesh assets/references approved
  assets/golden` clean for owner sources); no tree was regenerated.
- Loaded and applied these registered/project skills (read their `SKILL.md` in full):
  `pocket-biomes-techniques` (technique-library reuse/recording), `environment-composition` (spacing, focal point,
  negative space, camera comparison), `threejs-geometry` (GLB bounds and anchor geometry), `physics-tuning`
  (shared physical/frozen-lake feasibility and nav connectivity), `threejs-performance` (authoring-only validation
  and matched render comparison), `gamedev-verification` (real Studio interaction proof), `threejs-visual-validation`
  (fixed-camera captures/contact sheets) and the first-party `continuous-technique-learning` (library record workflow;
  no new MP4/keyframe analysis was run). Applicable `content/skills.json` usage entries were recorded for
  `threejs-geometry`, `threejs-performance`, `physics-tuning`, `gamedev-verification` and
  `threejs-visual-validation`; no skill was marked validated and no new skill was installed.
- Technique Library / local corpus: reviewed the existing indexed study of `C:\Users\phcar\game-learning\technic`
  (48 MP4s already hashed/keyframed in `reports/learning/technic/`, including `ANALYSIS.md`), especially V37
  `modular-kit-diorama-composition` (9-tile modular grids, focal hierarchy, shared scale) and the surface-coupling
  lesson for Frostveil snow/ice. This was analysis review, not video re-transcription; no code/assets were copied.
  Added one trial record `spatial-integrity-placement-validation` to `content/techniques.json` (46 total: 5
  validated, 35 trial, 6 studied) with measured evidence and limitations; no status was promoted to validated.

## 3. Root cause (code-backed)

Full analysis: `ROOT-CAUSE.md`.

1. `resolveSlots` placed the imported GLB **origin** on the slot point. Imported models are not authored at ground
   contact: e.g. `tree_coconut.runtime.glb` is skinned with `_WIND` (animated foliage bounds are not a ground
   anchor); the Coral Lagoon palm trunk root is at `(-0.797, 0, 0.840) m` while its mesh origin is `(0, 0)`, so
   the palm floated and overhung the north tile edge (`palm_cape.nw`).
2. The object registry carried no placement footprint, canopy envelope, clearances, support surfaces, category scale
   bounds or overlap policy. Colliders and visual bounds drifted from model geometry; water props sat above the
   pond bed; cross-tile/habitat seams had no validation.
3. Creature-use structures were miniature: eight of the nine shelters measured **89–117 cm** placed height (all
   eight below the adopted 150 cm creature-shelter floor; four below Curlet's 100 cm max height and one below its
   90 cm walking height), and the Coral Lagoon pier walkable deck strip was **64 cm** (60 cm planks) against the
   72 cm creature clearance. No entrance/interior checks existed.
4. There was no authoring-time spatial validator, no Studio overlays/issue navigation and no deterministic fix path.

## 4. Architecture implemented

### A. Metadata and schema (single registry)

- `src/core/spatialSchema.ts`: optional `placement` block on `ObjectDef` — `category`, `groundAnchor`, measured
  `bounds`, `support`, `footprint2d`, `canopy`, `clearance`, `navClearance`, `surfaces`, `scaleRange`, `overlap`,
  `floating`, `attached`, `entrance`, `interior` — plus `SpatialStandardsSchema` with thresholds in
  `content/standards.json` under `spatial` (`src/core/schema.ts` integrates it; `SPATIAL_DEFAULT` remains fallback).
- Derived measured metadata for **95** runtime GLB object definitions via `tools/spatial/derive-bounds.mjs`
  (`reports/spatial-integrity/derived-bounds.json`); **97 of 106** object definitions now have authored/derived
  placement metadata (95 measured + 2 manual overrides); 9 unmeasurable/procedural definitions keep the origin-anchor
  fallback and are reported as a known limit. Raw models were only read. Existing collider/tile/object architecture
  was extended rather than duplicated.
- Scale targets validated and adopted in `content/standards.json` (`spatial.scaleTargets`):

| category | proposed | adopted | note |
|---|---|---|---|
| small decor | 0.1–0.4 m | 0.15–0.4 m | raised floor for 33° camera readability; soft |
| shrub | 0.3–0.8 m | 0.5–0.8 m | kept inside existing bush range, soft |
| creature shelter | 1.5–2.2 m | **1.5–2.0 m** | hard; 2 m tile/decor ceiling rejects 2.2 m |
| standard building | 2.5–3.5 m | 2.5–3.5 m | added `scale.categories.building`; soft |
| landmark | 3.5–5.0 m | 3.5–5.0 m | added `landmark`; soft |
| small tree | 1.5–2.5 m | rejected | conflicts with existing tree floor 3 m; no current habitat uses it |
| medium tree | 2.5–3.5 m | 3.0–3.5 m | floor uses existing tree/creature ratio |
| large tree | 3.5–5.0 m | 3.5–5.0 m | soft |

### B. Shared anchoring, transforms and surfaces

- `src/core/tiles.ts`: `objectGroundAnchor()`, anchor-aware `resolveSlots` (compensates model origin; accounts for
  rotation, scale and tile rotation), water/frozen-lake surface handling and `ResolvedTile.frozenLake`; intentional
  floating/attached policy remains explicit. `src/core/physical.ts` returns frozen-lake ice at the water line
  (`water: false`, walkable: false). Render props, Rapier colliders, `PhysicalLayout`/`NavGrid`, pond anchors and
  validator all use the same resolved placement; the existing hybrid 2.5D visual swap (`src/render/props.ts`) only
  replaces display children and therefore shares the same resolved transform/footprint.
- `src/core/scale.ts`: placement categories select target ranges; supports `scale.categories.building/landmark`.

### C. Collision, overlap and composition validation

- `src/core/placement.ts` (pure TypeScript, no Three.js): broad-phase uniform-grid `SpatialIndex` with cached,
  fingerprinted profiles; incremental revalidation of only affected neighbourhoods; `validateLayout`,
  `validatePlacement` (drag preview), category policies and simplified envelopes (footprint circles/OBB,
  trunk/capsule solids, canopy bounds, clearance volumes, deck boxes).
- Policies: hard rejection for unsupported/floating, edge overhang, trunk/solid/structure penetration, structure
  clearance, blocked navigation/entrance/interior/bridge, cross-tile collision, excessive canopy overlap; soft
  overlap allowed for natural vegetation within configured limits; intentional floating/stacking allowed only via
  policy. Non-penetrating bounds intersections are not treated as mesh collisions.
- Composition checks: canopy envelope, scale dominance, density/open space guard and camera-readable scale targets.
  `src/core/validate.ts` + `tools/validate.ts` run spatial validation in the normal content pipeline
  (`standards.spatial.enforce = true`; spatial findings are errors by default, demotion is explicit and tested).
- Deterministic `planAutoFix` → `applyFixPlan` → `invertFixPlan`; never writes approved scenes/user saves.
  Authoring-time only: no all-object pairwise checks in the per-frame update loop.

### D. Studio integration

- `src/studio/spatialInspector.ts` (registered in `src/studio/panels/scene.ts`): overlays for ground contact,
  placement footprint, physical collider, canopy/visual bounds, navigation clearance and cross-tile pairs; object
  issues; scene report; click-to-select/focus invalid objects; live drag placement preview (`src/studio/viewport.ts`
  `onGizmoDrag`); Validate Scene / Validate All Habitats; Preview Auto-Fix; Apply selected fixes through
  `store.update` with Undo/Redo; automatic validation on add/move/scale/rotate/load and history changes; error,
  warning and valid states.
- `src/studio/panels/scale.ts` + `src/studio/scaleRef.ts`: Scale Inspector shows measured W×H×D, canonical size,
  instance multiplier, creature reference, category target range, ground contact/footprint, entrance clearance,
  before/after preview, mismatch warnings, apply-preview and reset-to-canonical (undoable), plus optional reference
  lineup (creature, shelter, building, small/medium/large tree, decoration).
- `src/studio/api.ts`: working-channel scene fetch passes `&scene=id`; `tools/content-io.ts` scene-aware content
  APIs support Validate All Habitats/candidate creation without touching `approved/`. No owner-approved layout or
  save path is written by auto-fix. `tests/approval.test.ts` adds scene-candidate approval coverage: approving a
  scene candidate writes its own habitat file (`sakura-retreat`) and leaves the default forest scene untouched.

### E. World Scale correction strategy

Measured with `tools/spatial/scale-evidence.ts` (`SCALE-AUDIT.md`): **13 creature-use structures** (9 shelters, 4
bridges) checked; entrance failures 0, interior failures 0, bridge failures 0. Clearances measured against Curlet
(90 cm walking, max 100 cm): entrance ≥72 cm, interior ≥66×110 cm, bridge deck ≥72 cm.

We evaluated a +25–50% building/shelter enlargement first. Eight of nine baseline shelters were 89–117 cm tall,
below the adopted hard 1.5 m creature-shelter minimum; a +50% step would still leave the four shortest below
1.5 m (89→134 cm, 90→135 cm, 97→146 cm, 98→147 cm), and several were already shorter than Curlet. We therefore
sized each asset individually to the minimum that meets measured clearance (151–198 cm; pavilion +19.1% because its
baseline slot scale was 0.94; others +32% to +90%), with no global multiplier:

| habitat | asset | baseline → corrected height | delta | placed multiplier |
|---|---|---|---|---|
| moonbell-springs | `cozy_nest` | 90 → 152 cm | +68% | ×1 |
| sakura-retreat | `sakura_pavilion` | 166 → 198 cm | +19.1% | ×1 (slot .94→1) |
| sakura-retreat | `cozy_tea_hut` | 115 → 152 cm | +32% | ×0.96 |
| autumn-hollow | `hollow_log_retreat` | 98 → 153 cm | +55% | ×1 |
| coral-lagoon | `lagoon_seashell_retreat` | 111 → 168 cm | +52% | ×1 |
| frostveil-village | `frost_alpine_cottage` | 117 → 163 cm | +40% | ×1.4 |
| frostveil-village | `frost_igloo_retreat` | 89 → 151 cm | +70% | ×1.7 |
| sunbloom-desert | `sun_sun_temple` | 100 → 189 cm | +90% | ×1.9 canonical |
| sunbloom-desert | `sun_nomad_retreat` | 97 → 184 cm | +90% | ×1.9 canonical |

Canonical object scale changes recorded in `content/objects.json`: `cozy_nest` ×1.68, `sakura_pavilion` ×1.12,
`cozy_tea_hut` ×1.32, `hollow_log_retreat` ×1.55, `lagoon_seashell_retreat` ×1.52, `sun_sun_temple` ×1.9,
`sun_nomad_retreat` ×1.9, `bamboo_cluster` ×0.95; `frost_alpine_cottage` ×1.4 and `frost_igloo_retreat` ×1.7 are
scene placement multipliers in `content/scenes/frostveil-village.json`. Colliders, placement footprints, ground
anchors, navigation clearance, interaction points and visual bounds were updated consistently through the shared
pipeline.

Oversized vegetation was evaluated for a 20–35% blanket reduction, then corrected per asset without a global
multiplier: crowding was solved primarily by removing duplicates and separating canopies (2 sakura accents, 1 golden
grove tree, 1 pine, extra rocks/stump removed), with selected trims including autumn hero maple and golden tree ×0.9,
coconut palm ×0.82 (scene scale 0.94→0.82), and bamboo canonical ×0.95 plus scene scaling. A blanket 20–35% shrink
was not applied to hero canopies because their deltas would push them outside the canonical tree band and weaken
silhouettes; the remaining 3 tall bamboo clusters and low groundcover placements stay as informational
`SCALE_MISMATCH` notes for owner review.

## 5. Habitat corrections (all provisional review candidates)

Candidates created through the Studio/API candidate path, status `candidate`, screenshots included:
`candidates/20261216-092034-spatial-integrity-and-world-scale-{forest,moonbe,sakura,autumn,coral-,frostv,sunblo}/`,
mapped in `reports/spatial-integrity/candidates-created.json`. Corrected working scenes remain provisional and
unapproved.

| habitat | props before → after | corrections |
|---|---|---|
| forest-glade | 18 → 18 | shifted/rescaled bush off rock; baseline validation 1 error → 0/0 |
| moonbell-springs | 39 → 38 | moved rocks, removed one overcrowding pine, adjusted rock offsets; architecture/vegetation scale audited; placeholder Moonbell tree remains the documented owner-tree gap |
| sakura-retreat | 63 → 61 | removed 2 ornamental accents and 1 rock, reduced crowding, pavilion scaled into 198 cm target, adjusted sakura/bamboo placement; preserved open meadow |
| autumn-hollow | 69 → 65 | moved/rescaled hero maple (×0.9), reduced golden grove 3 → 1 centred tree (×0.9), removed extra rocks/stump; canopy/structure seams cleared; hollow-log retreat enlarged |
| coral-lagoon | 45 → 45 | rebuilt pier (74 cm walkable deck, 76 cm planks, posts/rails moved out to ±0.40 m, footprint radius 0.8; `build_coral_lagoon_props.py`, `.blend` + `.glb` regenerated), palm ×0.82 and anchored on trunk root, coconut palm `creature-shelter_0` anchor moved to a walkable side and synced in `tree_coconut.motion.json` (clears two inherited unreachable shelter-anchor warnings), relocated coastal rocks/grape tree; seashell retreat enlarged |
| frostveil-village | 41 → 38 | reduced alpine pine crowding, moved frozen tree, enlarged cottage ×1.4 and igloo ×1.7 with offsets, removed/moved smaller props; frozen-lake/ice support valid |
| sunbloom-desert | 43 → 42 | enlarged sun temple and nomad retreat ×1.9, adjusted saguaro offset, removed extra sandstone rocks |

Validation summary (`summary-final.md`; baseline `summary-baseline.md`):

| layout | tiles | objects | baseline errors / warnings | final errors / warnings / info | cold validate ms | warm no-nav ms |
|---|---|---|---|---|---|---|
| forest-glade | 9 | 18 | 1 / 0 | 0 / 0 / 0 | 3.17 | 0.29 |
| moonbell-springs | 9 | 38 | 1 / 8 | 0 / 0 / 6 | 3.07 | 0.39 |
| sakura-retreat | 9 | 61 | 4 / 5 | 0 / 0 / 8 | 2.96 | 0.52 |
| autumn-hollow | 9 | 65 | 10 / 9 | 0 / 0 / 21 | 2.82 | 0.58 |
| coral-lagoon | 9 | 45 | 20 / 11 | 0 / 0 / 7 | 4.60 | 0.35 |
| frostveil-village | 9 | 38 | 11 / 8 | 0 / 0 / 4 | 2.58 | 0.25 |
| sunbloom-desert | 9 | 42 | 4 / 7 | 0 / 0 / 4 | 1.95 | 0.19 |
| **world-36** (4 joined habitats) | 36 | 182 | 16 / 23 | **0 / 0 / 35** | 13.63 | 1.56 |

50 informational `SCALE_MISMATCH` notes remain across the seven habitats (35 in the 4-habitat world-36 fixture):
47 low groundcover/stepping-stone/leaf-pile/starfish placements (4–11 cm vs 15–40 cm soft decor target) and 3 tall
bamboo clusters (128–156 cm vs 50–80 cm soft shrub target). They are not errors or hard defects, deliberately not
auto-silenced, and listed for owner review in `SCALE-AUDIT.md`. Earlier cross-habitat `STRUCTURE_CLEARANCE`
warnings in the 36-tile world were eliminated by the layout corrections.

## 6. Navigation, save/load and Studio runtime evidence

### Navigation (shared runtime `NavGrid` + `PhysicalLayout` + real anchors/pond POIs)

`node tools/spatial/nav-evidence.ts --channel=working` → `navigation.json`, `NAVIGATION.md`.
Every layout has one connected walkable component, zero unreachable anchors/pond spots, all creature spawns on the
main component, zero navigation errors/warnings, and an identical save/load transform hash.

| layout | walkable cells | components | walkable anchors | pond spots (unreachable) | spawns on main | A* route | save/load hash |
|---|---|---|---|---|---|---|---|
| forest-glade | 409 | 1 | 14 | 8 (0) | 1/1 | 4.44 m / 16 cells | `319cc90355d71f64` |
| moonbell-springs | 313 | 1 | 21 | 20 (0) | 1/1 | 1.31 m / 6 cells | `679acd5e621d5c74` |
| sakura-retreat | 328 | 1 | 8 | 24 (0) | 1/1 | 1.25 m / 6 cells | `7033516d07caa882` |
| autumn-hollow | 334 | 1 | 9 | 24 (0) | 1/1 | 4.75 m / 19 cells | `0477dfe35fc61dca` |
| coral-lagoon | 280 | 1 | 27 | 40 (0) | 1/1 | 12.62 m / 49 cells | `480cdcfb9c99e245` |
| frostveil-village | 321 | 1 | 22 | 8 (0) | 1/1 | 2.62 m / 9 cells | `208eddbaf34f7777` |
| sunbloom-desert | 356 | 1 | 10 | 8 (0) | 1/1 | 4.56 m / 18 cells | `a970cb19f6a0bd9e` |
| **world-36** | 1372 | 1 | 52 | 76 (0) | 4/4 | 10.68 m / 39 cells (21 smoothed waypoints) | `dfd2bc328c27ed19` |

Connected world path: `forest-glade:curlet-1` → `autumn-hollow:curlet-1`, crossing 3 habitat seams and 7 tiles;
spawn-to-spawn A* failures among the 4 creature spawns: 0; memory vs reparsed save hash both
`dfd2bc328c27ed19`. Full details in `NAVIGATION.md` and `navigation.json`.

### Studio runtime

- `node tools/spatial/verify-studio.mjs` → `studio-runtime/runtime-report.json`: **32/32 checks passed**, zero
  browser/page errors. Covers loaded scene validation, overlay groups drawing geometry, Validate Scene/All,
  warning/error states, focus invalid object, Preview/Apply Auto-Fix, Undo/Redo restoration, live drag preview,
  Scale Inspector fields/preview/apply/reset/reference lineup, and screenshots in `studio-runtime/`.
- `node tools/spatial/studio-verify.mjs` → `studio/studio-verify.json`: **10/10 steps passed**, zero browser/page
  errors; a second independent script driving the same Studio UI through overlays, validation, edits, auto-fix,
  drag preview, rotation warning and scale inspector (screenshots in `studio/`).
- Per-habitat before/after fixed-camera captures and limitations are in `VISUAL-REVIEW.md`; all 7 scenes have
  default + top captures, with zero scene errors in `capture-before.json`/`capture-after.json`.

## 7. Performance comparison

Authoring-time validation (`summary-final.md`): world-36 scene build 11.88 ms, resolve 1.27 ms, cold validation
13.63 ms with navigation, 1.56 ms warm without navigation (50 ms budget); per-habitat cold validation 1.95–4.60 ms.
`SpatialIndex` caches resolved profiles and revalidates only changed neighbourhoods. Nothing spatial runs per frame
in the game loop.

Matched render comparison (`node tools/spatial/perf-compare.mjs`, `performance-comparison.md`): baseline worktree
server 5201 (main `0b8d0614` content) vs current 5199 (feat/spatial-integrity working tree), fresh interleaved
pages, Present mode, 5000 ms steady-state rAF, 1280×800 DPR1 headless Chromium 141, same default camera per scene.

| habitat | props | draw calls | triangles | rAF avg fps (base → current) | p50 / p95 ms current |
|---|---|---|---|---|---|
| forest-glade | 18 → 18 | 204.7 → 205.3 (+0.3%) | 3,355,457 → 3,357,566 (+0.1%) | 59.15 → 59.96 | 16.7 / 17.6 |
| moonbell-springs | 39 → 38 | 375.9 → 371.3 (-1.2%) | 371,850 → 370,990 (-0.2%) | 59.75 → 59.95 | 16.7 / 17.6 |
| sakura-retreat | 63 → 61 | 779.0 → 769.4 (-1.2%) | 2,025,366 → 1,775,690 (-12.3%) | 59.95 → 59.95 | 16.7 / 17.1 |
| autumn-hollow | 69 → 65 | 813.0 → 772.3 (-5.0%) | 1,025,874 → 997,645 (-2.8%) | 59.96 → 59.95 | 16.7 / 17.1 |
| coral-lagoon | 45 → 45 | 466.4 → 466.3 (0%) | 1,026,012 → 1,026,422 (0%) | 59.94 → 59.95 | 16.7 / 17.2 |
| frostveil-village | 41 → 38 | 427.4 → 407.4 (-4.7%) | 1,185,476 → 931,731 (-21.4%) | 59.96 → 59.95 | 16.7 / 17.5 |
| sunbloom-desert | 43 → 42 | 635.4 → 623.5 (-1.9%) | 1,324,483 → 1,317,652 (-0.5%) | 59.95 → 59.96 | 16.7 / 17.7 |

All scenes stay at the ~60 fps headless rAF ceiling (current p95 ≤ 17.7 ms); corrected scenes generally reduce draw
calls and triangles through reduced crowding. GPU timer is n/a in headless Chromium; no packaged Electron desktop
FPS claim is made for this task. Load-ready times and raw values are in `performance-comparison.md` and
`performance-comparison.json`; load-ready differences include fewer props and cache warm effects.

## 8. Automated tests

`tests/spatial.test.ts` has 22 deterministic cases; the 14 required acceptance scenarios map as follows:

| # | acceptance test | case(s) |
|---|---|---|
| 1 | imported model with offset/incorrect origin | 1 (off-origin trunk stands on slot) |
| 2 | floating palm regression | 2 (Coral Lagoon coconut palm anchored) |
| 3 | scaled/rotated ground contact | 3, 3b (anchor/origin offset under scale, rotation, tile rotation) |
| 4 | raised tile / slope placement | 4 (raised level; overhang unsupported) |
| 5 | tree trunk intersection | 5 |
| 6 | excessive canopy overlap | 6 |
| 7 | allowed soft vegetation overlap | 7 |
| 8 | building and tree intersection | 8 |
| 9 | cross-tile collision | 9 |
| 10 | connected 36-tile layout | 10 (determinism + time budget) |
| 11 | creature navigation connectivity | 11 |
| 12 | save/load consistency | 12 |
| 13 | undo/redo after Auto-Fix | 13, 13b (approved layout never written) |
| 14 | intentional floating exemption | 14 |

Additional cases: drag preview without mutation, incremental SpatialIndex neighbourhood revalidation, profile
override/cache isolation, adopted scale targets inside standards category ranges, `scaleReport` candidate multiplier
measurement, enforce-by-default/demotion behavior. Existing approval and habitat tests were updated where the
shared placement/pier data changed (`tests/approval.test.ts` adds scene-candidate approval coverage for a
non-default habitat file; `tests/autumnHollow.test.ts`, `tests/coralLagoon.test.ts`, `tests/frostveil.test.ts`,
`tests/sunbloom.test.ts`, `tests/skills.test.ts` and `tests/tiles.test.ts` are updated expectations). The existing
`tests/hybrid.test.ts` asserts that every owner-tree `tree_*.motion.json` anchor record matches the registry; the
coconut palm motion-file synchronization keeps that contract passing. Full content suite runs via `npm run check`.

## 9. Changed files (branch `feat/spatial-integrity`)

- Core: `src/core/{spatialSchema,placement,tiles,scale,schema,validate}.ts`; regenerated
  `schemas/{objects,standards}.schema.json`.
- Studio: `src/studio/{spatialInspector.ts,api.ts,viewport.ts,scaleRef.ts,studio.css,panels/scene.ts,panels/scale.ts}`.
- Assets/tools: `tools/assets/build_coral_lagoon_props.py`, `assets/environment/coral_lagoon/lagoon_pier.blend`,
  `public/assets/environment/coral_lagoon/lagoon_pier.glb`,
  `public/assets/environment/tree-lab/tree_coconut.motion.json`,
  `reports/coral-lagoon/blender-qa/blender-build-report.props.json`;
  `tools/spatial/{fixtures.ts,measure.ts,derive-bounds.mjs,capture-studio.mjs,studio-verify.mjs,verify-studio.mjs,nav-evidence.ts,perf-compare.mjs,render-perf.mjs,scale-evidence.ts}`;
  `tools/{content-io,validate}.ts`.
- Content/Bible: `content/objects.json`, `content/standards.json`, all 7 `content/scenes/*.json`,
  `content/techniques.json`, `content/skills.json`; `bible/04-tiles-objects.md`, `bible/11-technique-library.md`,
  `bible/12-world-scale.md`, `bible/13-hybrid-pipeline-and-skills.md`, `bible/14-production-toolchain.md`,
  `bible/decisions/0044-spatial-integrity.md`, `bible/decisions/README.md`.
- Tests: `tests/spatial.test.ts` (new), `tests/approval.test.ts`, `tests/autumnHollow.test.ts`,
  `tests/coralLagoon.test.ts`, `tests/frostveil.test.ts`, `tests/skills.test.ts`, `tests/sunbloom.test.ts`,
  `tests/tiles.test.ts`.
- Evidence/candidates: `reports/spatial-integrity/` (ROOT-CAUSE, SCALE-AUDIT, NAVIGATION, REPORT, VISUAL-REVIEW,
  summary/navigation/performance/render/scale JSON+MD, before/after/contact/runtime/candidate screenshots, derived
  bounds, validation reports for every habitat + world-36), 7 candidate directories under
  `candidates/20261216-092034-spatial-integrity-and-world-scale-*`.

Owner: implementation agent on branch `feat/spatial-integrity` from `main` `0b8d0614`. Implementation commit
`0a78a4c2a1`, evidence/assets commit `d6ebd35b3b`, plus a docs/register follow-up commit on the branch; final gate results
are recorded in section 11 and `docs/consolidation/INTEGRATION-STATUS.md`.

## 10. Remaining limitations and unresolved items

- Independent visual QA (`visual-qa-reviewer`) unavailable due provider `usage_limit_reached`; subjective visual
  pass and owner approval are pending. Automated captures and measurements do not replace human art approval.
- 50 informational soft scale-target notes remain (47 low groundcover/decor placements, 3 tall bamboo clusters);
  documented for owner review, not silenced, not errors.
- 9 of 106 object definitions lack measured placement metadata and use the origin-anchor fallback until a model or
  manual override is supplied.
- Geometry envelopes are simplified (circles/OBBs/capsules/AABBs), not triangle-level mesh penetration; unusual
  concave assets may need manual override metadata.
- The 36-tile fixture joins 4 of the 7 registered habitats; the other 3 were audited solo and validated clean. The
  future 18-habitat roadmap is not generated here; new habitats must pass this quality gate before approval.
- Performance comparison is headless Chromium (no GPU timer); no packaged Electron desktop FPS/e2e/soak rerun was
  performed for this task. Authoring validation timings are Node single-run measurements (`measure.ts`).
- Skill registry note: `content/skills.json` records use entries for the five third-party skills applied here;
  `threejs-geometry` records in its `limitations` that `install.scripts` is 0 (no executable scripts shipped,
  none read or run; guidance applied from `SKILL.md`). `npm run validate` is green with 0 errors / 37 warnings:
  3 inherited content notices (`families.puddlim.collider`, `families.grubbin.collider`,
  `reaction.shelter_from_rain.trigger`) and 34 `skills.* used without any script read in full` notices
  (including `threejs-geometry`).
- `lagoon_pier.blend` is a local-only excluded asset in `publishing/asset-manifest.json`; the manifest was updated and
  `assets:verify` passed 1,734/1,734 required valid (5,068/5,068 optional present).

## 11. Final validation gates

All gates were run after the last implementation/content edit:

- `npm run check`: exit 0 — **70 test files / 814 tests pass**; validate **0 errors / 37 warnings** (3 inherited content
  notices + 34 `skills.* used without any script read in full` notices); `format:check`, schemas, `bible:check`
  (56 generated blocks in 18 chapters) and `skills:verify` (65 registered) pass.
- `npm run build`: exit 0 (Vite/Rolldown built in 877 ms; chunk-size advisory pre-existing).
- `npm run production:smoke`: exit 0 — physics **16/16** gates pass (`reports/tmp/toolchain/physics.json`).
- `npm run assets:manifest`: exit 0 — 6,802 excluded files, 4.04 GiB; final manifest SHA-256 recorded in
  `publishing/asset-manifest.json`.
- `npm run assets:verify`: exit 0 — required **1,734/1,734** valid (missing 0, invalid 0); optional 5,068/5,068 present.
- Studio runtime: `verify-studio` **32/32**; `studio-verify` **10/10**; navigation evidence and automated suite above.
