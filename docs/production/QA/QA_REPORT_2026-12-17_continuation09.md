# QA — Continuation 09 (2026-12-17)

Verdict: **Player-level gacha command layer now exists and is bound to durable transaction receipts, Dew/ticket tender, Stardust/history updates and real material grants. It is exposed only when a trusted host supplies a fully validated, grantable policy/catalog; the shipping runtime supplies none, so no new live machine, price or UI is enabled. BL-0016 remains in progress.**

## Implemented

- src/core/gacha.ts: GachaEntry optional `grant` metadata (`creature{species,variant}`, or tile/object/skin `{defId}`). Pure reducer still ignores grants when rolling; Player materializes only the chosen approved entry.
- src/core/playerApi.ts: optional `PlayerApi.gacha` facade with `draw(machineId,poolId?,opId?,useTicket?)` and `exchange(rarity,rewardId,poolId?,opId?)`; typed `GachaPlayerResult` receipt details and `gacha-result` event. Shipping UI/fake API need not implement optional facade and current UI does not call it.
- src/core/economy.ts: TransactionReceipt optional bounded `detail` string (zod max8192) persisted in existing v4 ledger. Existing receipts unchanged when no detail.
- src/world/player.ts: `GamePlayerOptions.gacha` trusted config; facade constructed only if policy/catalog validate and every approved entry resolves to an existing real grant definition in live content. Missing grants/config => facade undefined, not a rollable machine. `runCommand` extended to persist success detail and return stored detail on same-opId replay.
- Draw: passes current preview/saved creatures and inventory-derived owned stable IDs, calls reviewed reducer, debits Dew via Ledger for non-ticket draws, replaces gacha state, grants new/chosen material; duplicate outcome credits Stardust only and does not materialize another copy. Ticket draw consumes ticket/dewDelta0. Emits gacha-result + changed after commit.
- Grants: tile/object/skin reuse existing `grantReward` (real owned instance definitions); creature uses same roster rules as hatch (owned native species/variant, name, firstOfKind, active only under capacity, inactive beyond capacity, world rebuild/hatched event). Exchange grants selected approved material after exact Stardust deduction.
- Denials map insufficient tender to poor, unknown machine/pool to unknown, invalid/unapproved/unavailable to locked. Existing runCommand stores deterministic failures; success commit failure rolls back whole SaveState incl gacha wallet/history, Dew, inventory/roster and emits nothing.

## Verification actually run

- typecheck exit0. NEW tests/gachaPlayer.test.ts **7/7 pass** using real GamePlayer/Ledger and real content definitions with synthetic approval evidence only in test memory: no-config facade absent; draw debits Dew/adds tile/skin and persists receipt detail surviving JSON parse/reload; same-opId replay returns exact detail/state unchanged and different tender conflicts; first-new draws distinct missing tile/skin then third duplicate gives Stardust1 and no extra inventory; ticket draw costs0 Dew and consumes1, empty-ticket deterministic failure persists and cannot be bypassed by later ticket; failed commit rolls back all and retry grants once; exchange charges10 Stardust for chosen skin, replay no second grant, insufficient/unknown deny; approved creature grant adds roster entry and rolls back/replays; missing grant config hidden.
- Targeted gacha+Player/transaction suites47 tests pass. Full npm run check exit0 **78 files /927 tests** (+1 file/+7 vs920). npm run build exit0 new bundles desktop-DYdrDi4K.js / performanceRuntime-C0tkXhrA.js.
- No content JSON, prices, odds, approval registry, real saves, default newSave wallet values or live Shop changed. No config passed in src/world/world.ts or any shipping host; grep/constructor default null keeps gacha property absent. All player gacha tests are Node-pure; no live UI/reveal/history screen or packaged runtime feature claimed.

## Still open for BL-0016 / release

- Real approved machine catalogs built from content and a host wiring that passes them; currently synthetic approved fixtures only. Real approved native creature variants exist, but final price/weights/pity and capsule reward approvals remain Human decisions.
- UI to select machines/themes, disclose matched odds/pity, show normal/duplicate/pity/history, tickets count and exchange confirmation; capture real Electron flows. No new sales until approved.
- Independent review of this new Player slice not yet done (previous engine review covered pure reducer). Packaged artifact ca9a87ea…d29acf predates continuations06-09 builds, not repackaged; overall NOT release-ready.