# QA — Continuation 10 (2026-12-17)

Verdict: independent read-only review of continuation-09 Player gacha commands found no shipping-runtime blocker (shipping exposes no facade) but five defects in the test-configured command layer. **All five were fixed and covered by regressions. BL-0016 remains in progress; no live gacha/UI/approval exists.**

## Independent review — gacha-player-reviewer (no edits/commits; reviewed20b7fe2e on f5791565)

Reviewed src/core/gacha.ts, playerApi.ts, economy.ts and world/player.ts plus new tests. Focused gacha/gachaPlayer/gachaSave suites40/40 passed during review; no accounting defect found on normal Dew/ticket/duplicate-Stardust paths. Reviewer reported:

1. **High — prototype-key grants corrupt saved state.** Approved tile grant `defId:'toString'` resolved inherited Object.prototype via plain indexing; draw reported success with undefined type, JSON roundtrip parseSave returned null. Same class for skin/creature lookups.
2. **Medium — prototype-key machine/pool inputs throw.** `draw('toString')`, `draw('__proto__')`, `exchange(...,'toString')` raised TypeError instead of returning unknown.
3. **High — oversized outcome detail/fingerprint can be committed beyond receipt schema bounds.** RewardId8100 chars made detail length8305 >8192, JSON reload parseSave null.
4. **Low–Medium — replay trusted persisted detail shape.** Tampered detail `'null'` returned ok:true/detail:null; invalid/missing JSON returned storage.
5. **Medium — grant identities/tier/kind not strictly validated.** Duplicate entry ids allowed rare roll to re-resolve first common entry by id; unknown grant kinds could fall into skin branch.

Residual limits reviewer noted: 128-receipt cap evicts oldest opIds, which may later execute again without durable dedupe; no registry authenticity verification, ticket issuance, UI or Electron persistence evidence for this slice; no live config supplied.

## Lead fixes

- `gachaConfigUsable` now requires safe non-empty bounded own-property ids (machine/pool ≤64, entry ≤128, grant def ids bounded), unique stable entry id across each machine, explicit supported grant kind, own-property existing material, and exact rarity match between entry and actual tile/object/skin/variant definition before exposing facade. Oversized/prototype/duplicate/mismatched/unknown-grant configs => `player.gacha===undefined`.
- Own-property guards for machine/pool/variant/material lookups (including owned-id computation, draw resolution, exchange pools) keep untrusted command operand names from traversing Object.prototype; they deny unknown. Grant helper still rechecks own properties and explicit accepted kinds defensively.
- Generic runCommand rejects fingerprint >2048/kind>80 as conflict before snapshot/receipt. Success details >8192 bytes roll back complete snapshot/readySlots and return conflict; no oversized receipt can be committed. Facade replay validates persisted detail structurally AND requires its kind to equal the command kind. Invalid/tampered detail returns storage with no mutation (does not return forged success payload).
- Draw additionally checks reducer record machineId/poolId/rewardId exactly match request/selected entry before applying funds/grants.

## Verification actually run

- NEW three regression tests (total10) in tests/gachaPlayer.test.ts: inherited tile/skin/creature grants, duplicate entry IDs across tiers, unknown grant kind, mismatched material rarity, oversized8100-char id hidden facade; inherited machine/pool names return unknown without throwing and only existing failed-audit receipts are appended while wallets/inventory/gacha unchanged; 2100-char exchange rarity conflicts without receipt; tampered 'null', invalid JSON and wrong-kind detail replay all return storage and leave state unchanged. Original seven tests incl rollback/retry, ticket tender, duplicate Stardust, creature grants and valid replay remain green.
- Targeted tests10/10; full `npm run check` exit0 **78 files /930 tests** (+3 vs round6); `npm run build` exit0 desktop-BoUhNNI3.js / performanceRuntime-DsG5E7bu.js.
- No content/prices/odds/approval files/real saves/UI/host config changed. Dist refreshed only; no packaged artifact or public push. **Independent re-review confirmation:** gacha-player-reviewer inspected the remediation, reran tests/gachaPlayer.test.ts **10/10 passed**, edited nothing, and reported all F1–F5 fixed with no remaining blocker for this slice. Residual limits unchanged: no real approved catalog/host/UI/Electron evidence; evicted receipts beyond128 cap can replay.
