# R01 — Durable transaction receipts and commit-before-success

Date: 2026-12-16 (Asia/Bangkok) · Owner: lead orchestrator (Workstream B) · Branch: `feat/continuation-02`

## Outcome

BL-0011's core local command boundary is implemented: value-bearing commands are keyed, idempotent, durably committed and only then acknowledged to the player/world. Save schema v4 is additive; raw v3 saves still load and are preserved as the backup on first migrated write. This document describes the implemented slice and its evidence; it is not a release qualification or a claim about R04/R10 remote commerce.

## Architecture

- **Save v4** (`src/core/economy.ts`): `transactions: { nextSeq, receipts[] }`, at most 128 receipts `{ opId, kind, fingerprint, result, at, seq }`. v4 Zod schema accepts only bounded, typed receipts. v3/v2/v1 migrate additively; existing balances, roster, eggs, placements, unlocks, surfaces and unknown future fields survive. Existing v4 saves re-parse without losing receipts.
- **Transaction runner** (`src/world/player.ts`): `GamePlayer.runCommand` snapshots state, buffers emitted events, runs the command, records its receipt and calls the host commit hook. A repeated `opId` with the same kind + argument fingerprint returns the stored result without mutation or events; reuse with different arguments returns `{ ok:false, reason:'conflict' }`. Deterministic failures (for example `poor`) are receipted too, so a later retry of that operation cannot silently become a new charge. A bounded unique auto-key keeps existing UI callers commit-safe.
- **Covered commands:** `advanceOnboarding`, `buy` (eggs, incubator slots, capacity, tiles, objects, styles, habitat capsules and colour rerolls), `hatch`, `exchange`, `setActive`, `equipSkin`, `placeTile`, `pickUpTile`, `setObjectVariant`, `placeObject`. An explicit `opId` can be supplied to buy/hatch/exchange/advanceOnboarding; auto keys are stored in the receipt. Rename, read acknowledgements, settings and reset remain ordinary event-driven snapshots and do not grant/spend value.
- **Commit hook** (`src/desktop/main.ts` + `electron/main.cjs` + `electron/preload.cjs`): `pb:save-sync` is an Electron `ipcRenderer.sendSync` call into the existing `SaveStore.save` (write temp → fsync → atomic rename → rotate previous good backup). The renderer blocks until the shell returns acknowledgement; only then are collected player events released to the UI. Committed events do not trigger a redundant second snapshot write. In a plain browser without Electron, the hook uses synchronous localStorage and still returns ack/failure.
- **Offline value:** `catchUp` snapshots state before `reconcileOffline`; when offline dew is granted on an unlocked save it durably writes the new balance + monotonic watermark before showing the welcome-back/offline report. A failed commit restores the snapshot and shows a save warning instead of announcing an uncommitted grant.
- **Failure semantics:** an IPC error, thrown hook or rejected save returns `{ ok:false, reason:'storage' }`; state, roster, scene and presentation are restored from the snapshot, no buffered events are emitted, and the receipt/nextSeq are not advanced. The same operation id can be retried normally. Shell `pb:save-status` still reports failures for periodic snapshots.
- **Shell parity:** `electron/save-store.cjs` validates the v4 receipt envelope (result reasons, bounded receipt count, safe integers, required ledger) while continuing to accept legacy v3 raw saves. See ADR `bible/decisions/0045-save-v4-transaction-receipts.md`.

## Evidence

### Unit / fault injection

`tests/transactions.test.ts` (10 tests): commit-before-event order; replay without double charge or extra receipt; op-id conflict; stored deterministic failure replay; failed-commit rollback of balance/eggs/roster/presentation with zero events and restored ready-slot state followed by one successful retry; relaunch roundtrip through JSON + `parseSave`; idempotent creature exchange/dew grant; bounded receipts with monotonic sequence; auto-key compatibility; and a regression where a caller reserves an `auto:`-looking key under a frozen clock — the auto nonce must advance instead of spinning.

`tests/saveStore.test.ts`: raw v3 backup preservation is updated for the first migrated v4 write plus a new raw-v3 test; shell guard rejects malformed v4 receipts and unsafe integers. `tests/player.test.ts`: fresh v4 shape, real v3 additive migration preservation, v1 migration to v4. Existing save/player/economy tests were not weakened; expectations that asserted the old schema number were updated to v4.

### Real Electron runtime (dev runtime, built `dist/`, `--no-sandbox`, isolated Low-integrity temp profile)

`node tools/evidence/r01b-transactions-e2e.mjs` — **14/14 checks, exit 0**, 0 console/page errors, evidence `reports/production/r01-transactions/transaction-evidence.json` + 3 screenshots (final run after review fixes and final rebuild):

1. Wrote a real raw v3 save with 5,000 dew, started Electron; shell kept disk untouched at v3 while renderer migrated to v4 in memory.
2. Real Shop UI click on Meadow Egg (`40 dew`): primary save was already v4 with the egg and an `ok:true` buy receipt when the click returned; the click handler displayed inline feedback (`Meadow Egg — yours.`). Raw v3 bytes were rotated byte-for-byte to `save.backup.json`; points 5,000→4,960.
3. Second real UI click on the incubator slot (`90 dew`): points→4,870, slots→2, sequential receipt `seq:1` committed before success.
4. In-session same-op replay returned `{ok:true}` with no disk rewrite; reusing that op for another item returned `conflict` with no side effects.
5. **SIGKILL** to the Electron main process after commit (no graceful `beforeunload`/quit): on-disk primary stayed complete v4 with 4,870 points, 2 slots, 1 egg, both receipts.
6. Relaunch on the same profile restored exactly 4,870 points/2 slots/1 egg and unchanged primary bytes. Retrying the committed slot opId after relaunch returned stored success without charging, mutating state or rewriting disk; conflicting reuse was rejected.
7. A fresh explicit opId after relaunch (`op-after-relaunch`) bought a second Meadow Egg exactly once: 4,830 points, 2 eggs, third receipt `seq:2`; replaying it was also a no-op.

Screenshots: [live purchase with inline confirmation](reports/production/r01-transactions/visual/01-live-purchase-committed.png), [two committed purchases](reports/production/r01-transactions/visual/02-two-live-purchases-committed.png), [after kill/relaunch + fresh purchase](reports/production/r01-transactions/visual/03-after-kill-relaunch-new-purchase.png).

`node tools/evidence/r01b-offline-commit-e2e.mjs` — **3/3 checks, exit 0**, 0 errors. Fresh runtime fixture with one active native Curlet (rate 10/min), 100 dew saved 1 hour earlier. On launch within 8.7 s (before the 20 s periodic autosave) primary was already v4 with **453 dew** (353 offline earned) and `lastSeen` advanced; receipt ledger remained empty/valid. Renderer showed the same balance and welcome-back report; screenshot `04-offline-grant-durably-committed.png`. Evidence `reports/production/r01-transactions/offline-credit-evidence.json`.

`node tools/evidence/r01-save-guardian-e2e.mjs` — existing recovery/quarantine E2E re-run on the final build after v4: **14/14 checks, exit 0**, 0 errors. Per-command commits mean the backup after the two onboarding commands is the previous good checkpoint (`first_egg`) until graceful exit checkpoints the latest state; the refreshed evidence now asserts that semantics explicitly. Recovery, byte-exact quarantine, gated autosave and fresh-start choice remain green.

## Honest limits / residual work

- Receipts are local, bounded at 128 and single-writer (renderer main thread). Concurrent multi-process or server-side idempotency needs R02/R10; no remote commerce is implemented or claimed.
- A SIGKILL after acknowledgement is covered. Killing at every individual fsync/rename syscall in the real OS is not; those paths rely on the existing atomic-store unit fault injection. Power-loss durability is not certified hardware storage.
- Receipt replay intentionally does not replay one-shot success animations or events, because the committed state already reflects the result.
- Rename/settings/read acknowledgements/reset and passive interval snapshots are not receipted; offline grants are synchronously persisted before announcement. Unflushed passive ticks between 20 s snapshots can still be lost on abrupt termination, as before.
- Player-facing copy for `storage`/`conflict` is gentle and non-technical (`We could not save just now. Please try again — your dew is safe.` / `That click was already handled. Take a look before trying again.`) and is covered by Workstream A's UI model tests.
- Failed-commit rollback restores durable state, roster, tiles, skin/variant presentation and ready-slot flags. It rebuilds the world visuals (so transient positions/animations reset) and an uncommitted hatch/colour roll may consume RNG, so retrying a failed storage attempt can produce a different random result even though it charges only once. The ledger's sub-point fractional accumulator is not snapshotted; only the integer balance/watermark contract is restored.
- No new packaged `.exe` was produced; runtime evidence is Electron 45.7.0 dev-on-`dist/` under the documented staging workaround.

## Independent review and resolution

A read-only reviewer examined the diff, ran the focused suites (6 files / 76 tests at review time), and probed 38 schema/shell edge variants with zero disagreements. It initially withheld sign-off for two real blockers; both were fixed before the final build:

1. **Auto-key hang:** a caller-reserved `auto:` id could make the generator repeat forever on a frozen clock. Fixed by advancing a local nonce on every collision; regression test uses frozen time and reserved keys and completes.
2. **Offline save failure forfeited dew:** the first fix rolled back state and promised a retry without queuing one; the next tick advanced the watermark so lost offline dew could not be regranted. Final behavior keeps the granted state in memory on a failed synchronous write, warns that saving is delayed, and lets the existing 20 s periodic persist retry. If the process dies before it succeeds, disk still carries the old watermark and the next launch regrants offline dew instead of forfeiting it.

Non-blocking review items also addressed: `readySlots` is now part of rollback (no duplicate egg-ready event after a failed hatch), and transaction-event persist suppression is an exact synchronous-flush flag rather than a 100 ms timer, so rename/settings/reset commands immediately after a purchase still schedule their normal snapshot. Remaining documented limits above (receipt eviction, transient RNG consumption/visual pose reset on failed commit, no server authority) are accepted for this local slice, not silently waived as release qualification.
