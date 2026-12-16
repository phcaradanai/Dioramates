# 2026-12-16 — Production-baseline consolidation & repository cleanup

> **Follow-up status (same day):** the remaining five non-main branches intentionally retained at this checkpoint were subsequently archived externally and retired by the [final single-main cleanup](20261216-single-main-final.md). Local Git now has only `main` and the primary worktree; R&D knowledge was curated into main without its experimental code. This report remains the authoritative integration/runtime-validation record; the final cleanup report and current register supersede its remaining-branch list and publication receipt (P8).

**Scope:** pause new habitat production, audit every branch/worktree/stash, preserve unfinished and unapproved work, integrate completed compatible work into the full local `main`, validate the combined tree, clean obsolete branches/worktrees and synchronize GitHub only through the lightweight publisher. **No H07 or other new habitat was started.**

**Status:** complete production baseline — local `main` is the single authoritative starting point. All art/framing/layout corrections remain provisional; technical integration is not human art approval.

## 1. Commits, state and boundary

| Item | Value |
|---|---|
| Initial local `main` | `0b8d061451473cba23ade0d62163fdaba71b9d30` (checked out in secondary worktree `spatial-baseline`; clean) |
| Initial primary checkout | `feat/spatial-integrity` @ `982c2ff10c85cf49777598c61fea1bfd578174ed`, one local tracked override `.omp/config.yml` |
| Integration branch | `integrate/20261216-production-baseline` created in the clean `spatial-baseline` worktree from `main` `0b8d0614`; fast-forwarded to verified `feat/spatial-integrity` `982c2ff1` — no textual conflicts, no duplicate history, no cherry-picks |
| Merge into `main` | fast-forward `0b8d0614..982c2ff1`; `main` ref changed only after integration-branch gates and runtime evidence |
| Production code/policy baseline commit | **`164698755d1af738038ee756d2d37a4912c5e2fb`** — `chore(publishing): keep bulk per-angle QA renders local-only` (policy, classification code, tests, refreshed manifest) on top of `982c2ff1` |
| Final local `main` | baseline documentation/evidence commit **`4fa391e8cb44816945afdf08898bf71c84b1f18e`** = published P7 source; post-publication record commit follows it docs-only and is recorded in `FINAL-STATE.txt` / handoff |
| Published lightweight source | final pre-publication baseline commit; remote provenance in `PUBLISH-SOURCE.json` (see §9) |

Initial primary state: `M .omp/config.yml` only, no staged/untracked source, no stash, 12 worktrees, 15 local branches. The override changed the OMP default model role to `opencode-go/deepseek-v4.1-flash:max`; it was archived (diff + copies under the new checkpoint `patches/`) and restored to its committed value so `main` is clean. It was never committed as production work. The previous OMP interactive process had completed its session at 17:08:12 (+07); its two stale Vite dev servers and shell wrappers were stopped only after Studio verification. The OMP application process itself was left running/unmodified; no agent session, worktree in use or user data was terminated.

## 2. Branch / worktree / stash audit

All worktrees were inspected individually for staged, unstaged, untracked and ignored content (`worktree-audit.txt` in the recovery checkpoint). `git stash list` was empty before and after. Codex candidate worktrees contain only untracked copies of owner tree/reference assets already byte-identical to tracked copies in the primary/main tree, plus generated `.pyc`; they are pending/preserved art worktrees and were not removed.

| Source | Tip commit | Final status | Handling / reason |
|---|---|---|---|
| `feat/spatial-integrity` | `982c2ff1` | **integrated** — technical; art corrections provisional, 7 snapshots `candidate — pending human approval` | Fast-forward merged. Shared placement/scale architecture, Studio inspectors, corrected habitats + candidates now on `main`. Branch/worktree removed after merge. |
| `feat/habitat-02-sakura-retreat` | `18376aff` | **integrated** | H02/props/owner-tree library/skills/learning history already in `main`; clean worktree removed, branch safely deleted. |
| `feat/habitat-03-autumn-hollow` | `90862e0d` | **integrated** | H03 + seasonal atmosphere/leaves already in `main`; clean worktree removed, branch safely deleted. |
| `feat/habitat-04-coral-lagoon` | `b7708ed8` | **integrated** | H04 coastal kit/water/marine already in `main`; clean worktree removed, branch safely deleted. |
| `feat/habitat-05-frostveil-village` | `0e4b51e7` | **integrated** | H05 winter kit/hearth/snow effects already in `main`; clean worktree removed, branch safely deleted. |
| `feat/habitat-06-sunbloom-desert` | `6ee4c47d` | **integrated** | H06 wind/sand footprints/desert kit already in `main`; clean worktree removed, branch safely deleted. |
| `feat/user-graphics-performance` | `e69c5f88` | **integrated** | User-controlled graphics/FPS/power already in `main`; clean worktree removed, branch safely deleted. |
| `feat/world-camera-scalability` | `f2569d84` | **integrated** | World Camera/36-tile/adaptive runtime already in `main`; clean worktree removed, branch safely deleted. |
| `research/technique-rnd` | `bf1aeae8` | **preserved-only** | Active R&D run/trial caustic default-off research hook; explicitly research-only, not validated and README/ADR 0041 say not to cherry-pick into production without human art review/Electron/validation. Branch + worktree retained; recovery ref + verified bundle. |
| `wip/habitat-06-sunbloom-foundation` | `5651a7e5` | **preserved-only — superseded** | Interrupted foundation palette/materials only; all 30 added palette colours and 25 added materials are JSON-identical in final integrated H06. No worktree; branch deleted after recovery ref + verified bundle. |
| `art/grubbin-q4` | `b5aea57b` | **candidate — pending human approval** | Grubbin Q4 R02 review candidates; never in live registration. Branch + Codex worktree retained, recovery ref/bundle. |
| `art/creature-q4-final-audit` | `018dedff` | **preserved-only** | Q4 audit/optical candidates review-only; branch retained, recovery ref/bundle. |
| `codex/q5-rarity` | `0cf1998e` | **candidate — pending human approval** | Q5-rarity study + Q4 audit superset; no Q5 files live. Branch + Codex worktree retained, recovery ref/bundle. |
| `rejected/m06-art` | `7665a58d` | **rejected** | Rejected M06 experiment; never reapply. Branch retained by policy, recovery ref/bundle. |
| `integrate/20261216-production-baseline` | `982c2ff1` | temporary | Temporary integration branch deleted after merge; tips reachable from `main`. |
| `main` | `16469875` + baseline docs | authoritative | Single development baseline, checked out in the primary `Dioramates` directory. |

Historical recovery-only snapshots (`refs/recovery/20261215/*`, hidden Codex checkpoint tree, dangling WIP commits, old `master`, removed `Dioramates-clean`) remain preserved under their recorded refs/bundles; none is production. Earlier detailed registers are preserved in Git history at `982c2ff1:docs/consolidation/INTEGRATION-STATUS.md`; the current register is now authoritative.

## 3. What was integrated since the last published snapshot

- `main` already contained H02/H03, World Camera, User Graphics and the H04/H05/H06 task work from earlier agent sessions; this consolidation re-verified their unique commits are ancestors of `main` and found no dirty tracked work in their worktrees. Their previously uncommitted ignored logs/build backups were archived before removal.
- **Newly integrated at this checkpoint:** `feat/spatial-integrity` commits `0a78a4c2a160087944bf03d8ed3e7905f4951ce4` (shared placement/validation/scale + Studio + corrected habitats), `d6ebd35b3bf671f3f8f689096b6d05238680ca5f` (candidate review layouts/captures/pier asset/manifest), `982c2ff10c85cf49777598c61fea1bfd578174ed` (records). Forward-only fast-forward; source attribution preserved.
- **No duplicate/shared-system reimplementation was merged.** The spatial branch was based on latest `main` including all H04–H06 changes; its shared runtime changes were validated with every existing habitat, connected-world navigation and Electron Desktop. The R&D branch was deliberately not merged because it is an unvalidated research prototype with overlapping older `techniques.json`/`skills.json`/water.ts; merging it would have replaced current registries with a stale base or promoted an unapproved experiment. No blind newest-wins/ours/theirs resolution was used.
- **Publishing conflict resolved by classification, not deletion:** since P6, H04–H06 runtime assets and spatial evidence pushed the lightweight candidate to **213.70 MiB > 200 MiB target** (dry-run blocked, exit 1). Policy now treats two directories of bulk per-angle QA renders (`reports/moonbell-springs/blender-qa/`, `reports/trees/qa/`) as `generated-evidence` local-only even inside selected report prefixes. The tree contact sheet, desktop captures, reports and selected review evidence stay publishable. This explicitly implements the policy's “bulk QA evidence is local-only” rule; no runtime GLB, test, quality gate or 200 MiB target was weakened. `tools/repo/policy.ts`, `tests/repoPublishing.test.ts`, `publishing/policy.json` and refreshed `publishing/asset-manifest.json` record the rule (94 newly excluded QA files).

## 4. Approval, candidates and protected assets

- No human art approval was requested, granted or fabricated. `approved/` and `assets/golden/` were not modified; no approval file exists/was created in the baseline tree, and no creature registry was changed. The 52 human-approved native variants and 8 provisional Grubbin variants remain as recorded; no Q4 optical/Q5 candidate was promoted into live registration.
- `content/scenes/*.json` corrected layouts are technically integrated **provisional** working content. The seven `candidates/20261216-092034-spatial-integrity-and-world-scale-*/candidate.json` remain `status: candidate` awaiting owner review; `content/creatures/` and `approved/` are unchanged relative to `0b8d0614`/`982c2ff1`.
- Raw owner tree GLBs under `assets/models_mesh/trees/` and original references were never written by this task; runtime derivatives were not regenerated. `C:\Users\phcar\game-learning\technic` was never written; the R&D experiment and its 74-video index stay only on `research/technique-rnd`/its recovery bundle. Registered skills remain 65 (40 used on main after spatial evidence), technique registry 46 records / 5 validated unchanged, no skill was installed or marked validated.
- M06 rejected work remains only on `rejected/m06-art`; it was not reapplied.

## 5. Recovery checkpoint (incremental, verified)

`C:\Users\phcar\Dioramates-recovery\20261216-1715-pre-integration` was created **before** the first mutation (17:17:57 +07). It is additive; prior archives remain available and untouched.

- Git metadata, new `refs/recovery/20261216/*` (8 refs incl. `main-before`, spatial tip, R&D, WIP and candidate art), 33 recovery refs total.
- Verified branch bundles: `feat-spatial-integrity` 41,217,800 B SHA-256 `713E54F5…F05D7`; `research-technique-rnd` 515,663 B SHA-256 `A8BA515E…26D3`; `wip-habitat-06-sunbloom-foundation` 8,115 B SHA-256 `DF9AD3C4…2F02`; all `git bundle verify` exit 0. Older candidate-art bundles remain in the 2026-12-15 checkpoints.
- Uncommitted `.omp/config.yml` override archived (diff, copies, verified SHA-256 `AF0A6171…76E78F5`) before restoring the tracked file.
- Per-worktree audit (`worktree-audit.txt`) and archived 186 ignored non-cache files (2,343,909 B; logs, `.blend1`, one scratch script, local config snapshots) with SHA-256 manifest `worktrees/archived-ignored-sha256.tsv`. Skipped `node_modules/dist/release/reports/tmp/.pyc` only after classification as generated/reproducible. Codex untracked owner copies proven byte-identical to tracked main. See `RECOVERY.md`.
- Pre-spatial low-tier diagnostic raw report and final validation logs also preserved under the checkpoint `verify/`/`logs/`; `FINAL-STATE.txt` records final tips after publication.

## 6. Final validation on local `main` (fresh runs)

All results below were produced on the combined `main` tree after integration; raw logs are in the recovery checkpoint `logs/`, raw runtime reports/screenshots are tracked locally under `reports/spatial-integrity/production-baseline/` (bulk evidence excluded from lightweight publishing) and aggregated in `baseline-validation.json`.

### 6.1 Quality gates

| Gate | Actual result |
|---|---|
| `npm run check` | **exit 0** — 70 test files / **814 tests pass**; typecheck, validate, format check, schema check, Bible sync, skills verify, tests all pass. Validate: 0 errors / 37 pre-existing warnings. `tests/repoPublishing.test.ts` 10/10 incl. new bulk-QA classification assertions. |
| `npm run production:smoke` | **exit 0** — health/assets/physics; **16/16 physics gates pass**. |
| `npm run build` | **exit 0** — Vite/Rolldown built `dist/`; only pre-existing large-chunk advisory. |
| `npm run assets:verify` | **exit 0** — required **1764/1764 valid** (0 missing, 0 invalid); optional 5218/5218 present; expected required restore 2.09 GiB. |
| `npm run assets:manifest` | exit 0 — **6982 excluded files / 4.07 GiB**; manifest SHA-256 `f41f687d08dca89d7692f5a82c00ed0e87e8b91153ddfc493e5b5388bdb0a567` (final pre-publication manifest; see register). |

Note: verifying assets in the secondary `spatial-baseline` worktree initially reported 17 CRLF-vs-LF hash mismatches in tracked generated evidence; the manifest hashes match the primary working checkout (as in earlier milestones) and `assets:verify` passes 1764/1764 on primary `main`. The manifest was regenerated on primary `main`; this is a checkout-line-ending condition, not missing assets.

### 6.2 Every registered habitat + connected world — shared placement/physics/navigation

`node tools/spatial/measure.ts --out=reports/spatial-integrity/production-baseline/spatial --tag=baseline` on final `main`:

| Habitat | Tiles | Objects | Errors | Warnings | Info (soft scale notes) | Cold validate ms | Warm validate ms |
|---|---:|---:|---:|---:|---:|---:|---:|
| forest-glade (Curlet's Secret Garden) | 9 | 18 | 0 | 0 | 0 | 1.94 | 0.14 |
| moonbell-springs | 9 | 38 | 0 | 0 | 6 | 2.68 | 0.51 |
| sakura-retreat | 9 | 61 | 0 | 0 | 8 | 3.08 | 0.57 |
| autumn-hollow | 9 | 65 | 0 | 0 | 21 | 3.25 | 0.71 |
| coral-lagoon | 9 | 45 | 0 | 0 | 7 | 2.54 | 0.27 |
| frostveil-village | 9 | 38 | 0 | 0 | 4 | 2.75 | 0.20 |
| sunbloom-desert | 9 | 42 | 0 | 0 | 4 | 1.68 | 0.15 |
| **world-36** (4 connected habitats) | **36** | **182** | **0** | **0** | **35** | **13.45** | **1.32** |

All seven scenes remain 3×3 modular nine-tile habitats; shared tile/physics tests (including seams, compatible edges, water/frozen-lake support, creature metric scale) pass in the 814-test gate. Placement metadata covers 97/106 objects (95 measured + 2 manual); 9 keep the documented origin fallback; the 50 soft scale notes remain info, not hidden warnings.

`node tools/spatial/nav-evidence.ts` on final `main`: every habitat and `world-36` has **1 walkable component, 0 unreachable POIs/anchors, spawns on main (1/1; world 4/4), save/load instance hashes identical**. World-36: 1,372 walkable cells, real A* route 10.68 m across 7 tiles / 3 habitat seams to another habitat's creature, 0 spawn-pair failures, 182 objects. `npm run production:smoke` independently confirms ground/wall/water/fall/seam physics 16/16.

### 6.3 Studio runtime (real browser page, final `main`)

`node tools/spatial/verify-studio.mjs --base=http://127.0.0.1:5199 --out=reports/spatial-integrity/production-baseline/studio-runtime`: **32/32 checks passed, 0 browser errors**, 11 screenshots + `runtime-report.json`. Covers current Studio load, Spatial Inspector + World scale cards, Validate Scene/All Habitats with 0/0 for all seven, all overlays, object selection/focus, error and warning states, Auto-Fix preview/apply/Undo/Redo, live drag preview + undo, Scale Inspector dimensions/multiplier/clearance/reference lineup/preview/apply/reset. Earlier branch proof `studio-verify.mjs` 10/10 is retained in `reports/spatial-integrity/studio/`. Environment: 1440×900 DPR1 headless Chromium against the real Studio shell served by Vite dev server; no page/console errors.

### 6.4 Desktop Runtime — real Electron solo habitat matrix

Real Electron **45.7.0 dev runtime on fresh built `dist/`** (not a newly packaged exe), window 460×430 DPR1, `--no-sandbox` environment workaround, isolated `PB_USER_DATA` under ignored `reports/tmp` (removed after run; real player saves/settings untouched). Each habitat launched separately with built-in `--selftest=6 --tiers=low,medium,high --phases=active --weather=clear --hour=12`; all **7/7 exit 0**, 21 raw tiers/screenshots captured.

| Habitat | Low fps / GPU ms / calls / tris | Medium fps / GPU ms / calls / tris | High fps / GPU ms / calls / tris |
|---|---|---|---|
| forest-glade | 30.00 / 2.936 / 108.3 / 1,683,756 | 59.98 / 3.826 / 122.0 / 1,745,886 | 59.93 / 3.555 / 104.0 / 1,787,726 |
| moonbell-springs | 30.00 / 0.501 / 181.0 / 181,094 | 59.93 / 0.509 / 192.0 / 205,474 | 59.97 / 0.563 / 193.0 / 217,276 |
| sakura-retreat | 30.15 / 2.099 / 380.5 / 882,628 | 59.98 / 2.295 / 389.7 / 886,616 | 59.95 / 2.221 / 389.0 / 887,860 |
| autumn-hollow | 30.00 / 0.981 / 386.5 / 512,082 | 59.95 / 1.664 / 389.0 / 529,484 | 59.97 / 1.486 / 389.0 / 539,438 |
| coral-lagoon | 30.00 / 1.245 / 229.0 / 505,628 | 59.95 / 1.409 / 228.0 / 504,916 | 59.95 / 1.469 / 228.0 / 504,960 |
| frostveil-village | 30.00 / 1.503 / 193.0 / 448,912 | 59.95 / 1.363 / 212.0 / 454,260 | 59.97 / 1.586 / 208.0 / 449,332 |
| sunbloom-desert | 30.00 / 1.431 / 303.0 / 648,210 | 59.97 / 1.280 / 310.0 / 649,730 | 59.95 / 1.335 / 310.0 / 650,050 |

Low tier's effective target is 30 fps and it held 30–30.15; medium/high held 59.93–59.98 on every habitat. These are single-machine measured samples, not guarantees or multi-GPU claims. Weather/surface interactions, animations, water, footprints etc. are additionally exercised by the 814-test suite plus world rain/snow below.

### 6.5 Desktop Runtime — connected world, tiers, power, camera, weather

Existing 16-scenario suite logic run against final `dist/` via a checkpoint copy that only adds the same `--no-sandbox` staging workaround; each scenario isolated profile, **17/17 raw runs exit 0** (16 scenarios incl. two-launch camera save/restore; solo-H03 framing variant included). Real Electron, 460×430 DPR1, `--world=lab` = 4 connected habitats / 36 tiles where applicable. Raw in `reports/spatial-integrity/production-baseline/desktop-world/`.

| Scenario | fps (suite aggregate) | frameMs | GPU ms | calls | tris | Note |
|---|---:|---:|---:|---:|---:|---|
| solo-h03-medium-active (diorama framing) | 59.95 | 3.37 | 1.562 | 581.8 | 837,154 | 9 visible tiles |
| world-medium-active-overview | 59.59 | 7.49 | 5.856 | 1165.3 | 3,262,056 | 36 visible |
| world-high-active-overview | 59.49 | 7.48 | 6.005 | 1168.8 | 3,290,918 | 36 visible |
| world-low-active-overview | **25.05 aggregate** | 7.26 | 167.164* | 1109.0 | 3,173,146 | steady windows 30.0 fps; see cold-window note |
| world-eco-active-overview (`tiers=eco`) | **25.22 aggregate** | 7.52 | 175.037* | 1109.3 | 3,173,912 | steady windows 30.2 fps; see note |
| world-medium-focus-autumn-habitat | 59.43 | 6.89 | 5.917 | 994.9 | 3,070,066 | 34 visible |
| world-medium-close-autumn | 59.94 | 5.52 | 2.364 | 574.3 | 779,160 | 23 visible |
| world-medium-follow-creature | 59.99 | 5.19 | 2.640 | 402.1 | 637,212 | follows curlet; 17 visible |
| world-medium-rain-overview | 59.54 | 7.29 | 5.748 | 1120.7 | 3,233,414 | wetness 0.554, water 0.161; rain hits/deposits incl. splash/reactive counts captured |
| world-medium-snow-overview | 59.56 | 7.25 | 5.578 | 1122.7 | 3,215,556 | snow cover 0.564; surface state+events captured |
| world-medium-ambient-overview | 29.94 | 8.05 | 5.958 | 1154.9 | 3,252,868 | 30 fps ambient target met |
| world-medium-eco-overview (phase eco) | 15.00 | 9.37 | 6.124 | 1155.0 | 3,256,850 | 15 fps eco target met |
| world-medium-fpscap-30 | 29.88 | 7.28 | 5.658 | 1171.4 | 3,258,726 | 30 cap met |
| world-medium-fpscap-15 | 15.00 | 9.39 | 6.100 | 1160.6 | 3,259,166 | 15 cap met |
| world-medium-hidden-restore | — | — | — | — | — | real `win.hide()/showInactive()` 3 s: hiddenSimHz 2; plan simulated 3.0 s, missed/reconcile 0.019 s, dropped 0, steps 1; points 49→51→53→55; world time +3.0 s; focused after resume true |
| camera-save-world → camera-restore-next-boot | 59.20 → 59.98 | 7.44 → 7.15 | 5.781 → 5.513 | 1174 → 1158 | 3,276,234 → 3,268,864 | second isolated-profile launch restored saved camera state; `restoreMatchesPersisted=true` |

\* Cold first-window diagnostic: the suite's aggregate `fps` includes the first 1 s sample. On low/eco-tier active world runs that first sample read 0.3 fps with a ~1 s GPU-timer query; the remaining five steady windows were 30/31/30/30/30/29 and ~30. This shortfall was reproduced on the **pre-spatial `main` `0b8d0614`** built in the secondary worktree: aggregate **24.97 fps**, series `[0.3, 31, 30, 30, 30, 28.5]`, first GPU timer 898.7 ms. Final main: full-suite aggregate 25.05, series `[0.3, 31, 30, 30, 30, 29]`; immediate recheck low 25.13 and eco-tier active 24.97, both steady ~30. Therefore the aggregate low/eco-active shortfall (also noted in earlier world/user-graphics milestones) is **pre-existing and not introduced by this integration**; it is reported honestly, not waived. Medium/high world overviews meet ~60 fps in this run; older provisional call/triangle/RAM budgets and other earlier milestone limitations remain recorded, not retroactively solved here.

Limits of this runtime evidence: Electron dev runtime on built `dist/` rather than a newly packaged portable `.exe`; one local Windows/iGPU/460×430 DPR1 desktop window (Studio 1440×900 DPR1 headless Chromium); screenshot-based onboarding overlay may remain as in earlier milestones; no multi-hour soak, multi-hardware matrix or independent subjective visual approval was performed in this consolidation. Those are carried-forward limitations, not newly introduced regressions.

## 7. Cleanup performed after verification

Removed eight obsolete/integrated worktrees: `C:/Users/phcar/Dioramates-worktrees/{autumn-h03,coral-lagoon,frostveil-village,sakura-h02,sunbloom-desert,user-graphics,world-camera}` and `C:/Users/phcar/Projects/performance-idle/Dioramates-worktrees/spatial-baseline`. Normal `git worktree remove` returned 0 for each after status audit; it left only their `node_modules` junction stubs, which were confirmed to point at primary `node_modules`, unlinked without touching the target, and the empty directories removed. Primary `node_modules/vite` verified intact.

Deleted nine merged branches after `git branch -d` confirmed containment in `main`: five `feat/habitat-*` branches (H02–H06), `feat/user-graphics-performance`, `feat/world-camera-scalability`, `feat/spatial-integrity`, temporary `integrate/20261216-production-baseline`. Deleted superseded `wip/habitat-06-sunbloom-foundation` with `-D` only after its recovery ref + bundle were verified and all its palette/material additions were confirmed identical in final H06. Recovery refs/bundles and earlier backups were not deleted.

Removed only generated Electron validation scratch (`reports/tmp/production-baseline`, `reports/tmp/production-baseline-probe`; ~365 MB of disposable profiles/output copies). `dist/` is the fresh built final output; ignored local config snapshots/old `release/` in primary were not touched; no real player save/settings, owner asset, approval, candidate or recovery archive was deleted. Stale Vite dev servers only were stopped; OMP application process left untouched.

Remaining local branches: `main`, `art/grubbin-q4` (candidate pending approval), `codex/q5-rarity` (candidate pending approval), `art/creature-q4-final-audit` (preserved-only), `rejected/m06-art` (rejected), `research/technique-rnd` (preserved-only). Remaining worktrees: primary `main`, Codex candidate worktrees for Grubbin/Q4-final, and `technique-rnd` research worktree. None is a second development baseline; all unmerged items have a reason and recoverable location in the register.

## 8. Readiness for next habitat

The repository now has one clean buildable local `main`, all completed compatible habitat/system work integrated, candidate art and research isolated, and fresh combined validation evidence. H07 may start only from the final local `main` tip on a short-lived task branch/worktree with declared shared-file ownership; do not branch from old tips or `origin/main`. Owner art review of the seven provisional spatial candidates and all earlier open art/performance/quality limitations remain human follow-ups, not blockers to a clean technical baseline. **No H07 work was started.**

## 9. Lightweight GitHub publication — published and verified (P7)

Owner directive explicitly authorized publishing through the existing lightweight workflow if all gates pass. Only `tools/repo/publish.ts` was used; local full `main` history was never merged/rebased onto or pushed to `origin/main`, visibility and storage were not changed.

| Item | Verified result |
|---|---|
| Pre-push dry-run | `--dry-run --json` on clean committed `main` **ok=true, exit 0, blockers []**; source `4fa391e8cb44816945afdf08898bf71c84b1f18e`, source tree `dcffdc0f918a9f708d59a1f94cede5c790820c49`; included 1,896 project files / 200,983,075 bytes (191.67 MiB) within 200 MiB target, with `PUBLISH-SOURCE.json` 1,897 files / 200,983,352 bytes; largest included file 10,414,728 B (9.93 MiB, below the 10 MiB review threshold), zero over-threshold exceptions; excluded 6,982 files / 4,372,683,560 bytes; forbidden paths 0, LFS filters 0, unclassified 0; secret scan PASS 0 blockers / 502 reviewed pre-existing PII warnings (495 local-user-path + 7 email). Report `logs/publish-dryrun-final.json`. |
| Authorized push | `node tools/repo/publish.ts --push --authorized --confirm-public` with publisher identity `phcaradanai <phcaradanai@users.noreply.github.com>`; **exit 0**, `remoteVerified:true`, `pushExit:0`. Remote `main` non-force fast-forward P6 `9b3edc666f79c9a63b52b8940b387740ed596687` → **P7 `8075dcbb19e7562077996a456539776494b76adb`**, tree `34dfe3b2f701e5a2593e4d28d8c5ce4e646a47ed`, parent `9b3edc66…`, commit time 2026-12-16 18:06:48 +07. Report `logs/publish-push-final.json` / copied into `verify/`. |
| Provenance (`PUBLISH-SOURCE.json` at P7) | `publisher: tools/repo/publish.ts`, policy `dioramates-lightweight-v1`, `sourceCommit: 4fa391e8cb44816945afdf08898bf71c84b1f18e`, `sourceTree: dcffdc0f918a9f708d59a1f94cede5c790820c49`, `publishedAt: 2026-12-16T11:06:46.286Z`, `previousPublicationCommit: 9b3edc666f79c9a63b52b8940b387740ed596687`, `includedFiles: 1896`, `includedBytes: 200983075`, `excludedFiles: 6982`, `excludedBytes: 4372683560`, `assetManifestSha256: f41f687d08dca89d7692f5a82c00ed0e87e8b91153ddfc493e5b5388bdb0a567`, `snapshotDigest: 6d691b7936388b1bf01d9d076f097afa3efbe851cbbddeba836d9e465d15ced4`. Saved at `logs/remote-PUBLISH-SOURCE.json`. |
| Remote ref | `git ls-remote origin refs/heads/main` → `8075dcbb19e7562077996a456539776494b76adb`; local tracking `origin/main` refreshed to same commit (fetch only, no merge). |
| Fresh shallow clone verification | `C:/Users/phcar/Dioramates-recovery/20261216-1715-pre-integration/verify/publish-clone-verify` (cloned from https://github.com/phcaradanai/Dioramates.git, depth1): HEAD `8075dcbb…`, 1,897 tracked files, clean, `PUBLISH-SOURCE.json` matches local published source/digest/manifest. **14/14 key published files SHA-256 identical** to local main (AGENTS, consolidation report/register/recovery, policy, manifest, techniques, corrected coral scene, placement core, windSand renderer, spatial tests/tool, spatial REPORT, published NAVIGATION.md). Raw local-only evidence absent by policy (`production-baseline/studio-runtime/runtime-report.json` and spatial PNGs not on remote), `candidates/` absent, raw owner tree GLBs 0 tracked, only text `assets/environment/tree-lab/tree_sakura_ornamental.derivative.json` under assets/environment. Summary `verify/clone-verify-summary.txt`. |
| Limits | Fresh clone verification covers content, provenance and exclusions; `npm ci` + full asset restore + check/build/smoke were **not** rerun inside the fresh clone for this addendum (the same source passed all gates locally). No force, LFS, paid storage or visibility change. The docs-only post-publication record commit on local `main` is not part of P7, by design. |
