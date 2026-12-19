# QA Report — Continuation 02 (2026-12-16/17, Asia/Bangkok)

Overall verdict for this milestone: **verified technical slices integrated; project still NOT release-ready.** R01 local transaction boundary delivered; R07 second UX slice delivered as candidate; BL-0014 simulation evidence delivered without changing live economy; BL-0022 fresh bounded measurements obtained but performance stays open.

## Final gates on integrated working tree (then committed on local main)

| Gate | Command | Actual result |
|---|---|---|
| Full check | `npm run check` | **exit 0**, typecheck/validate/format/schemas/Bible/skills/tests pass; **74 test files / 874 tests passed** (baseline 72/834; +40 net) |
| Content validation | `npm run validate` | exit 0, **0 errors / 37 pre-existing warnings**, nativeApproved52 of60, skills65/40 used/0 validated, techniques51/20 research/5 validated unchanged |
| Build | `npm run build` | exit 0; only pre-existing large-chunk advisory. Final dist assets `desktop-k2vWnF1m.js`, `desktop-A427PFgf.css`, `performanceRuntime-CF_JPLxq.js` (built after review fixes) |
| Production smoke | `npm run production:smoke` | exit 0, physics **16/16** |
| Assets verify | `npm run assets:verify` | exit 0, required **1764/1764 valid**, optional **5339/5339 present** |
| Publish manifest | `npm run assets:manifest` | 7,103 excluded / 4.08 GiB, generated-evidence 5,030; SHA-256 `8eaee5db07f381a89ae1f342c05ad03d841458265d56dea1a289599dc3cb54f6`; new evidence local-only, no runtime/approved assets changed |

## Workstream evidence

### A — Visual/UX (R07/BL-0018, evidence for BL-0021)

- `npx vitest run tests/playerUiState.test.ts tests/playerUiFake.test.ts` → 41 tests pass (state31 + fake10).
- Real Electron final build `node tools/evidence/r07b-experience.mjs` → **exit 0, 26/26 checks, 22 screenshots, 0 console/page errors**, seeded three approved native variants + real passive accrual; all Settings tabs, Focus retention, Shop disclosure/live purchase/inline feedback/shortage copy, Habitat tabs/groups/actions/friendly labels, Collection friendly labels, compact 260/340/640 layouts, fresh onboarding exercised. See [visual review](../VISUAL_REVIEW/2026-12-16_continuation02_experience_candidate.md) and reports/production/r07b-experience.
- Assessment: stronger **V3 cohesive**, not V4 premium/signature. No new art/models/assets/economy values. Human approval pending; not self-approved.

### B — Core engineering (BL-0011 + v4 schema)

- `npx vitest run tests/transactions.test.ts tests/player.test.ts tests/saveStore.test.ts tests/economy.test.ts tests/player.flow.test.ts tests/offlineClock.test.ts` → 77 tests pass; transactions suite **10 tests**. Full suite includes UI harness updated for return value; no existing check weakened.
- Additive SaveState **v4** with transaction receipts; v1/v2/v3 preserve values and migrate; raw v3 kept in backup on first migrated write. ADR0045. Shell guard parity extended (reviewer 38 constructed edge variants, zero disagreements).
- Real Electron final build `node tools/evidence/r01b-transactions-e2e.mjs` → **exit 0, 14/14 checks, 0 console/page errors**: real UI Meadow Egg slot purchases; primary durable v4 + receipt immediately after click; raw v3 backup byte-exact; in-session same-op replay no rewrite, conflicting reuse rejected; SIGKILL after commit → valid primary with both receipts; relaunch exact 4,870 dew/2 slots/1 egg, replay unchanged, fresh opId buys once. Inline feedback visible (`Meadow Egg — yours.`).
- `node tools/evidence/r01b-offline-commit-e2e.mjs` → **exit 0, 3/3 checks**: 100 dew + one hour offline at 10/min → primary already v4 at 453 dew and watermark advanced within 8.7 s launch window (<20 s autosave); 353 offline earned; receipt ledger valid/empty; report/balance match.
- `node tools/evidence/r01-save-guardian-e2e.mjs` → **exit 0, 14/14 checks**: restored guarded backup, byte-exact quarantine, gated autosave untouched, explicit fresh start. Per-command commits mean backup is previous good checkpoint until graceful exit checkpoints latest; script assertions updated to that truthful semantics.
- Independent read-only `txn-reviewer`: initially found two real blockers (auto-key collision hang on frozen clock; offline failed-save forfeiting dew while promising retry) plus nonblocking concerns. Lead fixed both: collision-advancing nonce + regression test; offline grant stays in memory on failed sync write and periodic persist retries (crash before save leaves old disk watermark so next launch regrants); readySlots restored on rollback; exact microtask suppression replaces time-window suppression. Reviewer verified 6 files/76 tests at review time before fixes; fixes re-verified by final gates/runtime above. Residual limits documented in R01_TRANSACTIONS; not a server/hardware power-loss certification.

### C — Economy simulation (BL-0014, BL-0015..17 contracts)

- `npx vitest run tests/r03Simulation.test.ts` → **14/14 pass**. `node tools/simulation/run-r03.ts` → exit0, 141.79 s, Node v26.13.1, no new dependencies.
- **104 configs × 10,000 seeds = 1,040,000 runs**, 96 main +8 sensitivity; digest `9192757870df608f552fdff6cfe587cf4a153e11886849007a1f3f87e6eb49c0`; zero conservation failures; all main cells completed within365 days.
- Synthetic full-base 8h/day collection-first offline15%: P10/P50/P90/P95/P99 **24.04/27.13/30.04/30.33/32.04 days**, **88.4% by day30**; balanced P50 **24.25**, **97.8% by day30**; 16h finishes earlier (P50 16.29 collection-first), 2/4h take longer. Actual smaller catalog snapshot P50 **14.13 days** at reference. Live content/economy.json untouched. Report [R03](../SIMULATION/R03_SIMULATION_REPORT.md).
- Honest caveat: mapping legacy provisional expansion fees onto growth packages and other labeled assumptions are not approved; fee ×16 sensitivity gave P50 188 days. Recorded as new **BL-0026**. No live balance approval claimed. BL-0015 fail-closed eligibility still not implemented; actual eligible habitat rewards all18 provisional confirmed.

### D — Performance (R08/BL-0022 remains open)

- Fresh bounded suite on hash-identified pre-continuation integrated `dist/` (main d70bfb2f artifact, 253 files, aggregate SHA-256 `fe6015af…0162`, unchanged before/after), Electron45.7.0 dev-on-dist, 12/12 scenarios +2/2 probes exit0, 337.4 s suite (~6 min incl pilot). See [R08 measurements](../PERFORMANCE/R08_FRESH_MEASUREMENTS.md) and reports/production/r08-performance.
- Primary max-world medium@60: **59.88 fps mean /59.95 ring**, frame p50/p95/p99/max 16.7/16.8/17.0/17.1 ms, CPU ring mean **8.05 ms**, GPU mean **5.60 ms**, **1,157.3 calls**, **3,225,542 triangles**, JS heap154.4 MB, working set **2,523.7 MB**, GPU-resource estimate458.84 MB (not VRAM). Holds60 in clean row but misses provisional CPU/call/tri/RAM/estimate budgets.
- Solo H01 medium 59.82 fps, CPU2.38 ms, GPU4.68 ms, 180 calls, 3.29M tris (solo profile creatures0). Real blur Adaptive20/22: solo21.88/world21.83; focus return59.80/59.82; Constant visible-unfocused59.83. Misses: low@60 58.97 fps due one83.4 ms interval; medium Constant first active phase59.13 mean/58.97 ring with one83.4 ms interval; not waived.
- Fresh probes: World Lab Medium props **864 of1,112 main-pass calls (77.7%)**, **2,922,282 of3,168,138 main-pass tris (92.2%)**; overview LOD1 still leaves same prop mesh count. No optimization code changed; no packaged exe, measured VRAM, power, adaptive-pressure recovery, full B01–B07 or long soak. Numbers apply only to measured artifact, not later rebuilds.

## Scope / preserved assets

- No changes to content/*.json, approved/, assets/, original owner GLBs or real user save/profile (all runtime evidence uses isolated low-integrity temp profiles). No public push/publish.
- 65 project skills unchanged; available DeepSeek listed skills were not applicable to core save/simulation/performance work and none were executed. Project technique library unchanged (51). Workstream A used existing CSS/DOM only; no new art assets/techniques.
- Recovery ref `refs/recovery/20261216/pre-continuation-02` → d70bfb2f. Branch `feat/continuation-02` fast-forward integrated into local main only after final checks; no remote operation.
