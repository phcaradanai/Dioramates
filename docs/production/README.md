# Dioramates Production Documentation

Canonical staged-production records established in R00 (2026-12-16). Start with NEXT_ACTION.md for handoff; actual repository state always wins over reports.

| Document | Purpose |
|---|---|
| [PROJECT-SYNCHRONIZATION.md](PROJECT-SYNCHRONIZATION.md) | Current synchronization findings, corrections, evidence and open decisions |
| [CONTENT_REGISTRY.md](CONTENT_REGISTRY.md) | Shared registry architecture, status vocabulary and synchronization commands |
| [ASSET_REGISTRY.md](ASSET_REGISTRY.md) | Generated asset bindings, scene placement and runtime dependencies |
| [HABITAT_CATALOG.md](HABITAT_CATALOG.md) | Readable habitat catalogue regenerated from validated content: 20 registered scene files = 7 pre-existing + 13 new provisional Living gardens; unreviewed Thai names, 117 themed tile names, new landmarks/rotors; counts are not approvals |
| [living-gardens/README.md](living-gardens/README.md) | **Living gardens recovery quick status (2026-12-18):** technical recovery/integration complete on local `main`, provisional candidate pending Human Art and Thai review, 1,489 tests, 4/4 36-tile groups validated, previews and follow-ups BL-0061..BL-0064 |
| [living-gardens/IMPLEMENTATION_PROGRESS.md](living-gardens/IMPLEMENTATION_PROGRESS.md) | Living gardens status vocabulary, actual counts, recovery steps, every remaining mission item result/evidence, deviations |
| [living-gardens/TEST_EVIDENCE.md](living-gardens/TEST_EVIDENCE.md) | Pre-recovery baseline (one stale-manifest failure fixed by generated refresh), final gates, 33-test integration additions, static 36-tile metrics, built Electron runtime/camera/rotor/companion evidence, bounded performance, skills actually used |
| [living-gardens/KNOWN_ISSUES.md](living-gardens/KNOWN_ISSUES.md) | Provisional spatial/nav/anchor and cross-group clearance warnings, optional flower/rest POI tag gaps, legitimate zero-crossing seams, evidence limits, pending human/release gates |
| [living-gardens/CHANGELOG.md](living-gardens/CHANGELOG.md) | Living gardens changelog from Astra's commits through recovery finalization, explicit non-changes and rollback |
| [living-gardens/RECOVERY_AND_HANDOFF.md](living-gardens/RECOVERY_AND_HANDOFF.md) | Recovery checkpoint commit/ref/external backup, final branch, commit chain, final validation, restore/inspect/rollback and handoff |
| [NEXT_ACTION.md](NEXT_ACTION.md) | Concise persistent handoff: milestone, repo state, completed tasks, actionable tasks, blockers, pending approvals, next verification/action |
| [R00_BASELINE.md](R00_BASELINE.md) | Factual R00 audit: repo/plan state, executed baseline gates, system classification, catalog approvals, live visual baseline, prioritized findings |
| [BACKLOG.md](BACKLOG.md) | Persistent canonical backlog BL-0001..BL-0064 (resolved and open; updated 2026-12-18 with Living gardens items BL-0061..BL-0064) with mandatory fields, evidence, dependencies, acceptance criteria |
| [PROGRESS_REGISTER.md](PROGRESS_REGISTER.md) | Phase R00–R11 status and completed task records (owner, scope, non-goals, evidence, integration/rollback) |
| [DECISION_REGISTER.md](DECISION_REGISTER.md) | Reconciled E01–E12 approval ledger, precedence, supersessions, authority/gate separation |
| [INTEGRATION_REGISTER.md](INTEGRATION_REGISTER.md) | Branch/worktree, commit, scope, tests, art status, integration/rollback for this production cycle |
| [RELEASE_READINESS.md](RELEASE_READINESS.md) | G01–G14 release gate status (NOT RELEASE READY) and open blockers |
| [QA/QA_REPORT_2026-12-16.md](QA/QA_REPORT_2026-12-16.md) | First-slice executed checks, real Electron evidence, independent review log, residual QA limits |
| [QA/QA_REPORT_2026-12-16_continuation02.md](QA/QA_REPORT_2026-12-16_continuation02.md) | Continuation-02 gates: 74/874 tests, transactions14/14, offline3/3, UX26/26, recovery14/14, R03/R08 evidence, independent review fixes |
| [QA/QA_REPORT_2026-12-17_continuation03.md](QA/QA_REPORT_2026-12-17_continuation03.md) | Continuation-03 gates: 75 files/884 tests, BL-0015 fail-closed Shop6/6, BL-0013 clock tests4, local unsigned Dioramates portable candidate launch21/21 assertions + embedded-dist provenance caveat |
| [QA/QA_REPORT_2026-12-17_continuation14.md](QA/QA_REPORT_2026-12-17_continuation14.md) | Updated unsigned local portable500,394,342B from verified main42ece696 incl hatch accessibility; actual launch pass, embedded dist exact; not release-qualified |
| [QA/QA_REPORT_2026-12-17_continuation13.md](QA/QA_REPORT_2026-12-17_continuation13.md) | Real hatch reveal named dialog/focus exit/friendly copy/High Contrast; Electron33/33,27 captures,full939 tests; old exe stale for new bundle |
| [QA/QA_REPORT_2026-12-17_continuation12.md](QA/QA_REPORT_2026-12-17_continuation12.md) | BL-0017 non-live progression capacity contract + trial candidate,9 tests/full939; no runtime/persistence/migration yet |
| [QA/QA_REPORT_2026-12-17_continuation11.md](QA/QA_REPORT_2026-12-17_continuation11.md) | Fresh unsigned local portable500,377,442B from main9c4f2d72, real packaged launch exit0/pass, embedded dist exact; not release-qualified |
| [QA/QA_REPORT_2026-12-17_continuation10.md](QA/QA_REPORT_2026-12-17_continuation10.md) | Independent gacha Player review found five defects; all fixed/regressed,10 tests/full930; still no live catalog/UI |
| [QA/QA_REPORT_2026-12-17_continuation09.md](QA/QA_REPORT_2026-12-17_continuation09.md) | Continuation-09: test-configured Player gacha draw/exchange bound to durable receipts/grants;7 tests, full78/927; no live catalog/UI claim |
| [QA/QA_REPORT_2026-12-17_continuation08.md](QA/QA_REPORT_2026-12-17_continuation08.md) | Continuation-08:40px primary normal-desktop targets with Adaptive visible,29/29 checks25 captures; no gacha wiring claim |
| [VISUAL_REVIEW/2026-12-17_touch40_candidate.md](VISUAL_REVIEW/2026-12-17_touch40_candidate.md) | Touch-target candidate captures and compromises |
| [QA/QA_REPORT_2026-12-17_continuation07.md](QA/QA_REPORT_2026-12-17_continuation07.md) | Continuation-07: real Electron forced-colors High Contrast + keyboard arrow selection,29/29 checks25 captures, full77/920 |
| [VISUAL_REVIEW/2026-12-17_forced_colors_candidate.md](VISUAL_REVIEW/2026-12-17_forced_colors_candidate.md) | High Contrast Settings/Shop screenshots and remaining accessibility limits |
| [QA/QA_REPORT_2026-12-17_continuation06.md](QA/QA_REPORT_2026-12-17_continuation06.md) | Continuation-06: additive gacha state persisted v4, legacy/corrupt normalization + real Player commit proof, full77/920; no draw/UI activation claim |
| [QA/QA_REPORT_2026-12-17_continuation05.md](QA/QA_REPORT_2026-12-17_continuation05.md) | Continuation-05: non-live R04 gacha reducer 28/28 tests + reviewer edge fixes, full76/915; no live integration claim |
| [R04_GACHA_CONTRACT.md](R04_GACHA_CONTRACT.md) | Pure versioned gacha semantics, trial tables, review disposition and explicit live wiring gaps |
| [QA/QA_REPORT_2026-12-17_continuation04.md](QA/QA_REPORT_2026-12-17_continuation04.md) | Continuation-04: V4 Settings comfort/density 27/27 real checks, friendly product label, final exact-source portable hash ca9a87ea…d29acf + packaged launch60fps |
| [VISUAL_REVIEW/2026-12-17_acceptance_comfort_candidate.md](VISUAL_REVIEW/2026-12-17_acceptance_comfort_candidate.md) | Comfort/touch/version candidate captures with honest V4 gaps |
| [R04_ELIGIBILITY.md](R04_ELIGIBILITY.md) | BL-0015 explicit human-approval evidence/saleEnabled fail-closed runtime, tests and honest commercial gap; ADR0046 |
| [R01_TRANSACTIONS.md](R01_TRANSACTIONS.md) | BL-0011 local durable transaction receipts, commit-before-success, rollback, offline grant, reviewer findings/fixes and limits; ADR0045 |
| [VISUAL_REVIEW/2026-12-16_player_polish_candidate.md](VISUAL_REVIEW/2026-12-16_player_polish_candidate.md) | First-slice baseline vs polished candidate screenshots and human review checklist; status candidate pending human approval |
| [VISUAL_REVIEW/2026-12-16_continuation02_experience_candidate.md](VISUAL_REVIEW/2026-12-16_continuation02_experience_candidate.md) | Second UX slice before/after gallery, V0–V5 assessment (V3 candidate, not V4), interaction evidence, remaining weaknesses, human approval status |
| [SIMULATION/README.md](SIMULATION/README.md) + [R03_SIMULATION_REPORT.md](SIMULATION/R03_SIMULATION_REPORT.md) | Executed deterministic R03 candidate simulation: 104×10k seeds, synthetic full-base vs actual snapshot, sensitivities, modeling assumptions and limits; live economy unchanged |
| [PERFORMANCE/README.md](PERFORMANCE/README.md) + [R08_FRESH_MEASUREMENTS.md](PERFORMANCE/R08_FRESH_MEASUREMENTS.md) | Continuation-02 fresh bounded R08 measurements on hash-bound integrated dist (12 scenarios+2 probes); BL-0022 remains open; historical numbers kept separate |

Approved planning archive: [docs/Dioramates_Staged_Plan_REVIEW_v0.1/dioramates_review_pack/README.md](../Dioramates_Staged_Plan_REVIEW_v0.1/dioramates_review_pack/README.md) (status banners reconciled 2026-12-16; historical review wording preserved where relevant).

Existing canonical records kept and cross-referenced: bible/README.md (Master Bible), AGENTS.md, docs/ROADMAP.md, docs/consolidation/INTEGRATION-STATUS.md, docs/techniques/BACKLOG.md (technique-research-specific; not this backlog).

Evidence roots: reports/production/{r00-baseline,r01-save-guardian,r01-transactions,r07-player-polish,r07b-experience,r03-simulation,r08-performance}. Reproducible scripts under tools/evidence/ (r00-baseline-capture, r00-corrupt-save-repro, r01-save-guardian-e2e, r07-player-polish [first slice preserved]; r01b-transactions-e2e, r01b-offline-commit-e2e, r07b-experience, r08-performance); R03 runner tools/simulation/run-r03.ts. All generated evidence is local-only in the refreshed manifest; docs/tools/tests are tracked source.
