# 2026-12-16 — Global Object Placement & Spatial Integrity + World Scale correction

**Status:** **integrated (technical) into `main`** by the 2026-12-16 production-baseline consolidation (fast-forward
`0b8d0614..982c2ff1`, publishing-policy follow-up `16469875`). Engineering validation and runtime gates passed on the
integrated baseline. Art/layout corrections remain **provisional**; the seven candidate snapshots remain
`candidate — pending human approval` and are not human-approved. No art approval was recorded.
**Branch / worktree:** `feat/spatial-integrity` @ `C:/Users/phcar/Projects/performance-idle/Dioramates` (base `main`
`0b8d0614`).
**Owner:** implementation agent (this task).
**Approval:** no human approval was requested or recorded. `approved/` and `assets/golden/` were not touched; the
seven corrected scenes are queued as top-level `status: "candidate"` entries under
`candidates/20261216-092034-spatial-integrity-and-world-scale-*` with their scene payloads still `provisional`.

## 1. Outcome

One shared placement/validation architecture now serves Studio authoring, desktop/gameplay placement and future player
decoration/connected habitats: authored/derived placement metadata in the existing object registry, model-aware ground
anchors in `tiles.ts`, a cached broad-phase spatial index and category-policy validator with deterministic reversible
Auto-Fix, Studio Spatial Inspector overlays/actions and Scale Inspector, validated scene corrections for all seven
registered habitats, and real Studio/browser, navigation, performance and automated acceptance evidence.

Delivered evidence: `reports/spatial-integrity/REPORT.md` (architecture, per-habitat deltas, acceptance mapping,
changed files), `ROOT-CAUSE.md`, `SCALE-AUDIT.md`, `NAVIGATION.md` / `navigation.json`, `VISUAL-REVIEW.md`,
per-habitat validation JSON (`habitat-*.json`, `summary-final.*`), fixed-camera before/after captures, Studio runtime
report/screenshots, navigation/runtime checks and headless before/after performance artifacts. ADR: `bible/decisions/0044-spatial-integrity.md`.

## 2. Root causes and shared architecture

- **Root causes:** scene placement relied on model origin = ground for every asset without accounting for nested
  transforms/authoring pivots (the floating coconut palm's origin was 1.31 m from its trunk base); there was no shared
  placement metadata for footprints, canopies, clearance, surfaces or entrances; shelter/bridge clearances were not
  measured against creatures (baseline shelters were 89–117 cm tall vs 90 cm walking Curlet; the pier deck strip was
  64 cm vs 72 cm clearance); and authoring had no spatial validator, overlays or deterministic fix path.
- **Single registry metadata (`content/objects.json`):** optional `placement` block per object (`category`, `groundAnchor`,
  measured `bounds`, `support`, `footprint2d`, `canopy`, `clearance`, `navClearance`, `surfaces`, `scaleRange`, `overlap`,
  `floating`, `attached`, `entrance`, `interior`) validated by `src/core/spatialSchema.ts`; thresholds live in
  `content/standards.json` under `spatial` (`enforce: true`). 97 of 106 definitions have authored/derived metadata
  (95 measured via `tools/spatial/derive-bounds.mjs` + 2 manual overrides); the remaining 9 use the documented
  origin-anchor fallback.
- **Ground anchoring (`src/core/placement.ts`, `src/core/tiles.ts`):** pure resolve pipeline uses measured local bounds,
  support points and anchor, compensating origin offset across rotation, non-uniform/uniform scale and tile rotation to
  resolve contact against actual tile elevations/slopes/platforms/water/frozen-lake surfaces; explicit policies allow
  intentional floating/attached objects (animated foliage bounds are not ground anchors). Existing `physical.ts`
  frozen-lake ice is respected.
- **Validation + Auto-Fix:** `SpatialIndex` uniform-grid broad phase with incremental revalidation near edits; narrow
  checks use category-appropriate circles/OBBs/capsules/AABBs for ground support/edge support, solid/trunk/structure/
  roof penetration, canopy overlap, soft-vegetation overlap, entrance/interior/bridge clearance, cross-tile/cross-habitat
  pairs, navigation corridor/connectivity, density/open-space and silhouette/dominance + scale mismatch. `planAutoFix` is
  deterministic (smallest move then scale within policy, tightest overlaps first) and `applyFixPlan`/`invertFixPlan` give
  lossless undo; approved snapshots are never written.
- **Studio (`src/studio/spatialInspector.ts`, `panels/scene.ts`, `viewport.ts`, `panels/scale.ts`, `scaleRef.ts`, `api.ts`,
  `studio.css`):** Scene & Tiles Spatial Inspector with ground contact, placement footprint, physical collider,
  canopy/visual bounds, navigation clearance and cross-tile overlap overlays; object/scene messages, click-to-select/focus,
  live drag preview, Validate Scene, Validate All Habitats, Preview Auto-Fix, Apply selected fixes with Undo/Redo and
  automatic validation on add/move/scale/rotate/load/history. Scale Inspector (extended existing Scale overlay) shows
  actual/canonical W×H×D, multiplier, creature reference, category target range, ground contact/footprint, entrance
  clearance, before/after and Reset to canonical, plus an optional reference lineup. 3D and hybrid 2.5D share the same
  resolved transforms/ground anchors.

## 3. World scale & proportion corrections

- Adopted provisional calibration ranges (validated against tile grid, camera framing, creature size and navigation):
  small decor 10–40 cm, bush 30–80 cm, creature shelter 150–200 cm, standard building 250–350 cm, landmark building
  350–500 cm, small/medium/large tree 150–250 / 250–350 / 350–500 cm; preserved as `standards.spatial` targets with the
  existing canonical creature height cap.
- Measured baseline creature-use structures were uninhabitable (89–117 cm shelters for a 90 cm walking creature, two
  100 cm temples, 64 cm pier lane). A 25–50% trial enlargement was insufficient for several; each asset was corrected
  individually (not a global multiplier) to meet the measured shelter range and entrance/interior/bridge clearances:
  canonical scales `cozy_nest` ×1.68, `sakura_pavilion` ×1.12, `cozy_tea_hut` ×1.32, `hollow_log_retreat` ×1.55,
  `lagoon_seashell_retreat` ×1.52, `sun_sun_temple` ×1.9, `sun_nomad_retreat` ×1.9, `bamboo_cluster` ×0.95; scene scales
  `frost_alpine_cottage` ×1.4, `frost_igloo_retreat` ×1.7. `lagoon_pier` deck was rebuilt to a 76 cm-wide walkable lane
  with 40 cm posts.
- **13 creature-use structures checked (9 shelters + 4 bridges): 0 below creature clearance, 0 narrow entrances/interiors.**
  Colliders, footprints, ground anchors, nav clearance, interaction points and visual bounds update consistently through
  the shared pipeline. Oversized vegetation was trimmed/separated per asset (hero maples/golden trees ×0.9, coconut
  palm ×0.82, bamboo ×0.95 plus scene scaling; duplicate accents/pines/rocks removed) instead of a blanket shrink;
  remaining 50 soft-target info notes (`SCALE_MISMATCH`: 47 low groundcover/decor placements + 3 tall bamboo clusters)
  are documented for owner review, not silently suppressed.

## 4. Habitat corrections and review candidates

All seven registered habitats (including Moonbell Springs) were audited and corrected without changing identity:
Sakura Retreat (fewer sakura accents, pavilion ×1.12, open meadow cleared), Autumn Hollow (separated hero/golden canopies,
removed extra rocks/stump, hollow-log retreat ×1.55), Frostveil Village (cabin ×1.4 and igloo ×1.7 on the raised ridge,
reduced alpine crowding, snow/ice contact), Coral Lagoon (palm trimmed ×0.82 and anchored via measured ground anchor;
shell retreat ×1.52; pier widened; rocks/grape tree relocated), Sunbloom Desert (saguaro conflicts resolved, rocks
removed, temple/retreat ×1.9), Moonbell Springs (rocks/pine spacing adjusted), Forest Glade (bush/rock clearance).
Per-habitat details and property deltas are in `REPORT.md` §5–§6 and `habitat-*.json`.

**Validation (`summary-final.md`, `standards.spatial.enforce = true`):**

| scope | tiles | objects | errors | warnings | info | cold validate ms | warm validate ms |
|---|---|---:|---:|---:|---:|---:|---:|
| 7 registered habitats | 9 each | 18–65 | 0 | 0 | 50 | 1.95–4.60 | 0.19–0.58 |
| connected `world-36` | 36 | 182 | 0 | 0 | 35 | 13.63 | 1.56 |

Budget: 36-tile layout validates in well under 50 ms; per-edit revalidation touches only affected grid cells (no
per-frame all-pairs runtime checks). Corrected scene payloads and screenshots are stored in seven candidate
directories; working `content/scenes/*.json` carries the corrected layouts as `provisional` pending owner review.

## 5. Studio, runtime navigation and visual evidence

- **Studio runtime (`studio-runtime/runtime-report.json`):** 32/32 checks passed with zero browser/page errors on the
  live Studio at 1440×900, covering overlays, Validate Scene/All Habitats, click-to-focus invalid object, error/warning/
  valid states, Auto-Fix preview, apply selected + Undo/Redo, live drag preview, Scale Inspector preview/apply/reset,
  reference lineup and screenshots; `verify-studio.json` 10/10 checks.
- **Navigation evidence (`NAVIGATION.md`, `navigation.json`):** every registered habitat and `world-36` has one connected
  nav component, zero unreachable POIs/anchors; a real A* route crosses seven tiles and three habitat seams; nav and
  physical collider hashes are stable across save/load; `production:smoke` physics 16/16 passes.
- **Visual evidence:** fixed-camera 1280×800 DPR1 default and top perspective captures for all 7 habitats before
  (`main` `0b8d0614`, server 5201) and after (corrected tree, server 5199), plus contact sheets and Studio screenshots.
  Independent `visual-qa-reviewer` was unavailable (`usage_limit_reached`, fallback off); no subjective visual pass or
  art approval is claimed — the owner must review the candidate captures.

## 6. Performance comparison

`reports/spatial-integrity/performance-comparison.{json,md}` (interleaved headless Chromium, equivalent camera/scene
settings, 1280×800 DPR1) shows all seven scenes at the ~60 fps rAF ceiling with corrected scenes generally lower or
equal draw calls/triangles (e.g. Sakura 779→769 calls / 2.03M→1.78M tris, −12.3%; Frostveil 427→407 calls / 1.19M→0.93M tris,
−21.4%; Autumn 813→772 calls / 1.03M→1.00M tris, −2.8%); load-ready differences reflect fewer props and cache warm-up.
Authoring validation timings above. GPU timer is
n/a in headless Chromium; **no packaged Electron desktop FPS/e2e/soak claim is made for this task** and existing
quality/FPS modes are untouched.

## 7. Preparation: skills, techniques and assets

- Loaded and applied project skills `pocket-biomes-techniques`, `environment-composition`,
  `continuous-technique-learning`; loaded registered third-party skills `threejs-geometry`, `physics-tuning`,
  `threejs-performance`, `gamedev-verification`, `threejs-visual-validation` (`content/skills.json` records use entries
  for the five third-party skills; no new skill validated, scripts only read/run where recorded, no unregistered skills).
- Reviewed the local technique corpus `C:\Users\phcar\game-learning\technic` (study material only) and recorded one new
  trial technique `spatial-integrity-placement-validation` in `content/techniques.json` (46 total, 5 validated, 20
  research sources); existing `metric-scale-validation` updated with this task's evidence.
- Inspected the owner tree library (`assets/models_mesh/trees/`), reused existing owner GLBs/runtime derivatives; no raw
  owner model was modified and no tree geometry was regenerated. The coral pier rebuild used the existing
  `tools/assets/build_coral_lagoon_props.py` recipe; original owner assets are preserved.
- Real player saves were not written: `%APPDATA%\pocket-biomes\save.json` SHA-256 `2d00d9d7…` and `settings.json`
  SHA-256 `98148d87…` match the recorded baseline; `approved/` and `assets/golden/` are clean.

## 8. Validation gates (after final implementation/content edits)

| Gate | Result |
|---|---|
| `npm run check` | **exit 0** — 70 files / **814 tests** pass; validate 0 errors / 37 warnings (3 inherited content notices + 34 `skills.* used without any script read in full` notices); format, schemas, Bible sync (56 blocks / 18 chapters), skills verify (65 registered) pass |
| `npm run build` | **exit 0** — Vite/Rolldown built (877 ms); chunk-size advisory pre-existing |
| `npm run production:smoke` | **exit 0** — physics **16/16** gates pass (`reports/tmp/toolchain/physics.json`) |
| `npm run assets:manifest` | **exit 0** — 6,802 excluded files, 4.04 GiB; final manifest SHA-256 recorded in `publishing/asset-manifest.json` |
| `npm run assets:verify` | **exit 0** — required **1,734/1,734** valid (missing 0, invalid 0); optional 5,068/5,068 present |
| Automated spatial suite | `tests/spatial.test.ts` 22 deterministic cases covering all 14 required acceptance scenarios (mapping in `REPORT.md` §8) |
| Studio runtime | `verify-studio` **32/32**; `studio-verify` **10/10**; zero browser/page errors |
| Navigation | 7 habitats + `world-36`: 1 nav component each, 0 unreachable POIs/anchors; cross-seam A* route; save/load stable |

## 9. Changed files, owner, branch, commits

Changed-file groups: core `src/core/{spatialSchema,placement,tiles,scale,schema,validate}.ts`, regenerated `schemas/{objects,standards}.schema.json`;
Studio `src/studio/{spatialInspector.ts,api.ts,viewport.ts,scaleRef.ts,studio.css,panels/scene.ts,panels/scale.ts}`; content
`content/{objects,standards,techniques,skills}.json`, `content/scenes/*.json`, rebuilt coral pier Blender/GLB/report,
`public/assets/environment/tree-lab/tree_coconut.motion.json`; Bible `bible/decisions/{0044-spatial-integrity.md,README.md}` + generated `bible/{04-tiles-objects,11-technique-library,12-world-scale,13-hybrid-pipeline-and-skills,14-production-toolchain}.md`; tools `tools/spatial/*`, `tools/{content-io,validate}.ts`; tests
`tests/spatial.test.ts` + existing habitat/approval/scale tests; evidence `reports/spatial-integrity/*`, seven
candidates, `publishing/asset-manifest.json`; ADR/register/docs. Full list in `REPORT.md` §9.

| Item | Record |
|---|---|
| Owner | implementation agent (leader for this task) |
| Branch / base | `feat/spatial-integrity` from `main` `0b8d0614` |
| Implementation commit | `0a78a4c2a1` on `feat/spatial-integrity` |
| Evidence/assets commit | `d6ebd35b3b` (generated candidates, captures, rebuilt pier assets, manifest) |
| Follow-up record | docs-only commit updating consolidation/register/report/AGENTS with final commit hashes |
| Integration status | **integrated (technical) into `main` at `982c2ff1` / baseline `16469875`; corrected layouts are provisional, candidate snapshots remain `candidate — pending human approval`; no art approval implied** |
| Recovery reference | `refs/recovery/20261216/feat-spatial-integrity` (branch tip `982c2ff1`); `C:\Users\phcar\Dioramates-recovery\20261216-1715-pre-integration\git\feat-spatial-integrity.branch.bundle` (SHA-256 `713E54F5…F05D7`, verified) |

## 10. Remaining limitations and unresolved warnings

- 50 informational soft scale-target notes remain (47 low groundcover/decor placements, 3 tall bamboo clusters),
  documented for owner review rather than forcing blanket shrinks.
- 9 of 106 object definitions lack measured placement metadata and keep the origin-anchor fallback until a model or
  manual override is supplied.
- Collision/clearance envelopes are simplified circles/OBBs/capsules/AABBs, not triangle-level mesh penetration; unusual
  concave assets may need manual overrides.
- The connected `world-36` fixture includes 4 of the 7 habitats; the other 3 were audited solo. New habitats must pass
  this mandatory Spatial Integrity + World Scale gate before approval.
- Independent visual QA was unavailable (`usage_limit_reached`); only automated capture/runtime checks were run.
- Performance evidence is headless Chromium (no GPU timer); no packaged desktop run/soak was rerun for this task.
- `lagoon_pier.blend` is a local-only excluded asset in `publishing/asset-manifest.json` (verified present/valid by
  `assets:verify`).
- Gameplay-physics solid-object penetration prevention remains tracked as runtime work in Bible ch.14; this task adds
  authoring validation and shared resolved placement/colliders (navigation and smoke tests pass), not a new Rapier
  solver.
- **No human approval.** Corrected layouts are technically integrated as provisional working content; the seven
  review candidates remain candidates pending owner approval of exact hashes in the Studio approval workflow. The
  original task branch was merged fast-forward without a merge commit/conflict; technical integration is not art approval.
