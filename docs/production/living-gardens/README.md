# Living gardens — recovered and finalized (technical)

> **2026-12-18 update:** the garden layouts, trees and tile ids described in this recovery record were superseded by the [habitat art correction](../habitat-art-correction/README.md) ([ADR 0072](../../../bible/decisions/0072-habitat-art-correction.md)). This folder keeps the recovery evidence as it was.

Date: 2026-12-18 (Asia/Bangkok) · **Technical recovery and integration complete on local `main`; candidate pending Human Art and native Thai review; unreleased; no remote push.**

This directory is the authoritative recovery record for the unfinished Living gardens work left by Astra 6.3 on `codex/living-gardens` from local `main` `00fe8af9`. It preserves Astra's creative direction, implementation, assets, tests, previews and documentation, and records only the validation, test/tooling additions and documentation performed during recovery.

## Quick status

| Question | Answer |
|---|---|
| Habitats | **20 registered scene files** = 7 pre-existing + **13 new provisional Living gardens** (117 named tile placements). The economy/collection theme catalogue separately has 18 themes; not the scene count. |
| Design / approval status | **Candidate pending human approval** — `meta.status: "provisional"`, ADR 0071 Proposed, no `approved/` edits. Automated parity is not human art or Thai approval. |
| Automated tests | **1,489 passed / 1,489 in 121 files** (`npm run check` exit 0). Recovered baseline had 1,472 tests with 1 stale-manifest failure; fixed by generated manifest, then +17 recovery tests. |
| Typecheck / validate / catalogs | Typecheck exit0; validate **0 errors / 47 warnings** (34 skill notices +4 pre-existing +9 new provisional garden warnings); en-US and th-TH each **1,766/1,766 keys (100%) across 27 catalogs**, unused0/hardcoded0. |
| Production build | **exit 0** (Vite; only existing large-chunk notice). |
| Physics | **16/16 PASS**. |
| Combined 36-tile validation | **4/4 groups pass**: 36 tiles each, 0 composition issues, one nav component, all POIs with cells reachable, 24/24 static and 4/4 runtime cross-habitat routes, 60/60 seams elevation-matched per group with 0 physical height mismatches, real Electron 0 renderer errors. See caveats below. |
| Built Electron runtime | **13/13 solo gardens +4/4 composed groups completed, errors []**, 19 fresh recovery captures. Real wheel/drag camera checks 8/8; both moving landmarks pass weather/rotation checks; discoveries 16/16 rows; cross-seam companion play 4/4. |
| Performance | Bounded high-tier 960×720 short samples on AMD Radeon 860M: medians ~59.88 FPS all views; solo GPU p50 1.945–8.023 ms; connected GPU p50 8.533–14.174 ms with 629–852 calls /2.47M–5.64M triangles and occasional missed frames (G1 p95 33.3 ms; G4 p99 33.2 ms). Not a soak, not release sign-off. |
| Remaining warnings / backlog | **BL-0061** provisional spatial/seam/anchor warnings; **BL-0062** missing optional flower/rest POI tags; **BL-0063** new gardens not enabled in production connected roster (36-tile only staged fixture); **BL-0064** human art/Thai review + full soak/matrix pending. |
| Preview locations | Astra preserved: [gardens.jpg](../../../reports/production/living-gardens/gardens.jpg), [weather.jpg](../../../reports/production/living-gardens/weather.jpg), [companions.jpg](../../../reports/production/living-gardens/companions.jpg), [connected.jpg](../../../reports/production/living-gardens/connected.jpg), [runtime.json](../../../reports/production/living-gardens/runtime.json). Recovery: [solo/](../../../reports/production/living-gardens/recovery/solo/) (13), [weather/](../../../reports/production/living-gardens/recovery/weather/) (2), [connected/](../../../reports/production/living-gardens/recovery/connected/) (G1–G4). |
| Human visual approval required? | **Yes — explicitly pending** for all 13 garden designs, palettes/tree glazes, landmarks/ornaments, gestures and Thai copy. Nothing in this record grants it. |

## Documents

| Document | What it covers |
|---|---|
| [IMPLEMENTATION_PROGRESS.md](IMPLEMENTATION_PROGRESS.md) | Status vocabulary (technically validated / candidate pending human approval / integrated / blocked / rejected), actual habitat & test counts, recovery steps, every remaining mission item with result and evidence, deviations. |
| [TEST_EVIDENCE.md](TEST_EVIDENCE.md) | Pre-recovery baseline including the one stale-manifest failure and its generated fix; final gate results; 33-test integration additions; static 36-tile tables; built Electron runtime measurements, rotor/camera/discovery/companion details; deviations from Astra's report; skills actually used; preview index. |
| [KNOWN_ISSUES.md](KNOWN_ISSUES.md) | Exact remaining spatial/navigation/anchor warnings with root cause; cross-group seam clearance observations; missing optional behavior tags; zero-crossing seam explanations (legitimate collision boundaries); evidence limits and release-governance items. |
| [CHANGELOG.md](CHANGELOG.md) | Changelog/recovery ledger from Astra's first ownership commit through recovery finalization, what was added/changed/fixed, explicit non-changes and rollback. |
| [RECOVERY_AND_HANDOFF.md](RECOVERY_AND_HANDOFF.md) | Recovery checkpoint commit/ref/external backup, final branch, commit hashes, final tree/remote status, how to restore/inspect, handoff. |
| [Habitat catalog](../HABITAT_CATALOG.md) | All 20 registered scenes, Thai/English unreviewed names, the 13 gardens' seeds/counts/tree/unreviewed Thai names/discovery tags, 117 themed tile names, new landmark definitions, rotors. |
| [Backlog](../BACKLOG.md) | Canonical persistent backlog; new BL-0061..BL-0064 appended (existing IDs unchanged). |
| [Game Bible ch.01](../../../bible/01-game-design.md) | Prose section "Registered habitat scenes beyond the Golden Scene" (generated blocks untouched by hand; skills use table refreshed via sync). |
| [Integration status register](../../consolidation/INTEGRATION-STATUS.md) · [Production integration register](../INTEGRATION_REGISTER.md) · [Progress register](../PROGRESS_REGISTER.md) · [Next action](../NEXT_ACTION.md) | Existing canonical registers updated with the recovery status, owner, commits, evidence and next actions. |
| [Root HANDOFF.md](../../../HANDOFF.md) · [AGENTS.md](../../../AGENTS.md) | Handoff and working rules/status kept current; Astra's original handoff text preserved in root HANDOFF. |

## Reproduce

```powershell
npm run check                         # 121 files / 1,489 tests + typecheck, validate, format, schemas, Bible, skills, i18n
npm run build                         # Vite production dist (ignored)
npm run production:physics            # 16/16 checks
npm run i18n:check                    # 1,766 keys × 27 catalogs per locale, both 100%
node tools/living-gardens/validate-static.ts          # writes recovery/static-validation.json
node tools/living-gardens/validate-runtime.mjs --phase=solo      # after build; 13 built-Electron solo scenarios + camera/rotors
node tools/living-gardens/validate-runtime.mjs --phase=connected # after build; 4 fitted 36-tile staged-fixture scenarios
```

Runtime tools create disposable staged copies and isolated `PB_USER_DATA` profiles; they never touch a real player profile or edit production content. They use Playwright `_electron` with test-only `--no-sandbox` as the repository's existing evidence scripts do; results are short bounded technical evidence, not a packaged/installed release test or a long soak.

## One-line handoff

The recovered Living gardens implementation is preserved, technically validated, documented with its remaining provisional warnings in the backlog, and integrated into local `main`; **human visual and native Thai approval remain required and no public/release action was taken.**
