# QA — Continuation 12 (2026-12-17)

Verdict: **BL-0017 initial pure progression-capacity contract and non-live trial candidate delivered;9 tests pass. No Player/save/UI wiring; live game remains legacy capacity until Human decisions and integration. BL-0017 in progress.**

## Delivered

- NEW src/core/progressionContract.ts version1 pure functions. Rules are caller-supplied; code embeds no live prices, edition availability or conversion. `validateProgressionRules`: square plot side, slots per plot, positive integer plot grant, integer edition active cap, maxTiles=maxPlots*plotSide². `deriveCapacity`: usable active slots = min(maxPlots-limited completed plots × slots/plot, owned total slot entitlements, edition active cap); typed fail-closed invalid rules/edition/entitlements, includes limiting factor and breakdown. `canActivateMore`: false on invalid or at capacity. `previewCapacityChange`: before/after usable slot counts and `restingNeeded=max(0,currentActive-afterSlots)`; does not mutate roster or choose who rests.
- NEW docs/production/candidates/r05-progression-trial-v1.json marked status candidate/live false. Contains trial rules only from BL-0017/R03 direction:3×3 plot with3 slots per plot; Demo max2 plots/18 tiles/active cap4; EA max4/36/12. **Not live content or approval.** Explicit pending human decisions: edition availability/naming, conversion of legacy joint tiers to separate entitlements, starter slot grant/purchase schedule, completed-plot identity/adjacency/theme rules against real layouts.

## Verification actually run

- tests/progressionContract.test.ts **9/9 pass**: candidate non-live + structural validity; EA sufficient entitlements at1/2/3/4 completed plots gives active slots3/6/9/12; entitlements limit owned slots even with4 complete plots; completed plots alone cannot bypass owned entitlements; Demo edition cap4 below its plot/entitlement ceiling while EA reaches12; at-capacity activation denied in plot/entitlement/edition-bound cases; removing complete plot from6 active→3 capacity reports restingNeeded3 without mutating input; below edition cap plot-limited reduction reports explicit resting; malformed rules/entitlements/unknown edition fail closed. Over-cap completed plot counts are clamped to edition plot grant for slot derivation; geometry is not validated here.
- `npm run typecheck` exit0. Full `npm run check` exit0 **79 files /939 tests** (+1 file/+9 vs prior930). `npm run build` exit0. Rebuilt dist aggregate remains **253 files/573,946,210 bytes SHA-256 `2b53796c635112e7a0052fd4f39d356cbd7ec57d16230031e214f39fba950801`**, identical to repo/embedded digest of continuation11 artifact; new module is not imported by runtime bundle, so current local exe runtime assets remain exact. Source-only module/candidate is not embedded, no repackage/public push needed.

## Explicitly not done / limitations

- No edits to content/collection.json,prices,legacy `capacityAt` or Player/GamePlayer/save schema. BL-0017 actual game behavior remains unfixed; buying a legacy tier still raises active capacity as before.
- No completed-plot detector: caller supplies validated completedPlots count. 3×3 contiguous block detection, mixed/duplicate themes, blocked/water cells and save migration/Demo→EA path remain open. Starter/purchased slot ownership is abstract totalSlotEntitlements only; no payment schedule or legacy conversion mapping implemented.
- No roster UI warning/choice flow, screenshots or Electron evidence. No external review yet. BL-0016 live gacha/UI unchanged disabled. Overall NOT release-ready; goal remains active.