# QA — Continuation 03 (2026-12-17)

Verdict: fail-closed paid reward eligibility and residual offline clock edges verified; BL-0015/BL-0013 technical gaps closed. A fresh **local unsigned Dioramates portable candidate exists and actually ran**, with a documented embedded-dist provenance caveat. Project **still not release-ready**.

## Final gates

- `npm run check` → **exit 0, 75 test files / 887 tests passed** (continuation02:74/874; +1 file/+13 tests: rewardEligibility9 + offlineClock1 + playerUiState3). `npm run validate` 0 errors/37 warnings; schemas/Bible/skills synchronized.
- `npm run build` final exit0 after game-feel completion; repo dist newer than packaged embedded dist. Actual packaged embedded dist aggregate hash `57c79e35…81e67` (253 files,573,922,551 B); final repo dist includes desktop-D5eX12zf.js and later has not been repackaged.
- Real Electron dev-on-dist final: `node tools/evidence/r04-eligibility-e2e.mjs` **6/6 checks, exit0,0 errors**; refreshed `node tools/evidence/r07b-experience.mjs` **26/26 checks, exit0,0 errors,22 captures** under approval-gated Shop.
- Targeted transaction/offline/eligibility tests: tests/transactions10, offlineClock4, rewardEligibility9 pass; no existing tests weakened. `production:smoke` and `assets:verify` rerun after manifest refresh below.

## BL-0015 fail-closed paid reward eligibility

- Schema gained optional explicit `CatalogApproval{status:'approved',registry}` on habitat/skin/tileReward/objectReward and capsule `saleEnabled`; no real content approvals changed. `schemas/collection.schema.json` regenerated.
- Strict runtime pools require playable + non-empty approval evidence (+ approved habitat for tile rewards), binding resolution, `saleEnabled===true`, and complete approved entries for every weighted rarity. Unknown/malformed/missing approval fails closed. `rollCapsule` locked before RNG/spend when unavailable.
- Native eggs/hatch/paid colour rerolls use `strictApprovedVariantFilter` + `rollColorStrict`; egg availability requires every weighted species to have approved variants; no fallback to provisional art. Grubbin8 provisional never paid-rollable; provisional-only ready egg stays intact; owned provisional-only creature gets no colour offer and cannot be charged.
- Shop actual runtime: Meadow/Gilded eggs stay available with odds, include button and real inline purchase; Habitat Capsule and Style Capsule render calm Locked rows with copy `Not on sale yet — new treasures are on the way`, no price button/odds. Direct `buy('capsule:habitat/style')` returns `{ok:false,reason:'locked'}`, dew and inventory unchanged. Evidence [eligibility-evidence.json](../../reports/production/r04-eligibility/eligibility-evidence.json), screenshot reports/production/r04-eligibility/visual/01-shop-approved-rewards-only.png.
- Validator rejects any capsule with `saleEnabled:true` while approval/pool issues exist. Synthetic unit fixture (test memory only, clearly named) proves approved sales work when evidence exists, removal of one approval excludes exact reward, missing sale flag closes machine, malformed evidence rejected.
- Human decision pending: which provisional reward art to approve/replace and when to re-enable capsule sale. No sales price or final gacha rules self-approved. Full report [R04_ELIGIBILITY.md](../R04_ELIGIBILITY.md), ADR0046.

## BL-0013 residual offline/clock edges

- Visible-frame abnormal gap threshold tightened from5000 ms to **250 ms** (normal15fps frame≈67ms); gaps above tolerance reconcile once via monotonic watermark instead of dropping seconds. Residual sub-threshold jitter documented (<~0.15s per isolated hitch).
- `reconcileOffline` returns optional `clockRollbackSeconds` only when clock is behind watermark; desktop shows gentle non-punitive notice for rollback≥2s explaining offline dew pauses until time catches up. No duplicate grant; future anchor preserved.
- tests/offlineClock.test.ts **4 pass** incl1.2s suspension,12h rollback + partial300s recovery, no double credit. Real host clock was not changed; contract tested pure, notice wired to existing HUD toast path.

## Local portable candidate (R09/R11 preparation only)

- **Artifact:** [release/Dioramates-0.1.0-mvp2-x64.exe](../../release/Dioramates-0.1.0-mvp2-x64.exe) — local ignored build output, **500,392,139 bytes**, mtime 2026-12-17 00:35:55 +07, SHA-256 `e3ffc1b80362d518eccc6716560e79075672e0ace00a376de5e8753b047163d8`.
- PE metadata read successfully: ProductName **Dioramates**, FileDescription `Dioramates: a cozy living diorama for the desktop.`, version0.1.0-mvp2, **NotSigned**. package.json description/productName/artifactName changed to Dioramates; npm package name pocket-biomes/appId/version remain legacy (BL-0019 partial/BL-0025 open).
- Actual bounded packaged launch `--no-sandbox --selftest=2 --tiers=medium --phases=active --weather=clear` with fresh isolated Low-integrity PB_USER_DATA: exit0, ~54.13s including NSIS extraction; raw report `packaged:true`, runtime `packaged Electron`45.7.0, medium active **59.95 fps**, frame p95 **3.4 ms**, **180 calls**, **3,293,044 triangles**, screenshot captured. Real `%APPDATA%/pocket-biomes` save/settings hashes unchanged. Evidence reports/production/release/{portable-verification.json,selftest-portable-raw.json,portable-desktop-medium-clear.png}; tools/release/** reproducible.
- **Provenance caveat:** electron-builder packaged the fresh build at17:31:58Z (embedded `resources/app/dist` verified exact match aggregate57c79e35…81e67). Lead's later rebuild at17:33:31Z for final BL-0013/continuation03 repo dist (f921e942…ec67c9) occurred during NSIS compression, so the exe **does not embed the final repo dist**. It includes BL-0015 fail-closed eligibility/warm copy but not later P3 offline-gap/threshold tweak. A fresh repackage (~4 min) is required for exact final source attribution; no claim this artifact equals final main build hash. Still real playable candidate, not a release qualification.
- No signing certificate/publisher validation/update-rollback matrix; not public, no push/publish. Old PocketBiomes exes remain untouched.

## Agent/workstream notes

- `release-eng`: packaging metadata change, local portable build and verified launch; evidence as above. No commit/push.
- `game-feel` agent delivered a late partial slice (balanceCue helpers, index hooks) with no CSS/tests. Lead reviewed and completed it: pure balanceSnapshot/balanceCue tests added (playerUiState34 total, +3), CSS-only tactile dew-pill gain/spend cues and soft sparkle layers for reward receipts/new discoveries/flourish hatch, reduced-motion hides ornaments. Real Electron final verified pill `is-spend`/data-balance-cue=spend on actual purchase; reward sparkles are inert on current content because paid capsules are approval-locked (not claimed as runtime-captured). Touch-target expansion, Settings460 compaction, press-spring and axe/screen-reader review remain open V4 debt.
- Root owned BL-0015/BL-0013 core, docs/registers, final gates and integration. No new art/assets/content balance changed; existing owned legacy rewards preserved. r07b screenshots refreshed with new provider copy/locked rows.


## Final manifest

publishing/asset-manifest.json refreshed for newly tracked release evidence/r04/r07b screenshots: **7,108 excluded files / 4.08 GiB**, generated-evidence5,035, SHA-256 `6b417ad0641a4633c5f2c4751fe80df4b37ea8cdd05f26bef38aab8b01545557`. Artifact exe stays local ignored; no runtime/owner assets changed.
