# R04 Gacha Contract — Continuation 05 foundation (2026-12-17)

Status (continuation09): **reviewed reducer + additive persisted state + optional Player draw/exchange command layer with durable outcome receipts and real content-defined material grants. Shipping runtime supplies no trusted catalog, so facade is absent and no new live machine/UI/price exists. BL-0016 remains in progress.**

## What landed

- New pure module `src/core/gacha.ts`: policy/catalog validation, immutable deterministic draw reducer, per-scope pity counters, first-new preference, Stardust wallet + exchange sink, machine tickets, bounded persisted history and disclosure derived from the same policy/counters the draw uses.
- New `docs/production/candidates/r04-gacha-trial-v1.json`: explicit **candidate-not-live** direction document carrying only trial values supplied by the approved direction (duplicate returns/costs, creature/habitat pity, new-first intent, shared style wardrobe concept). Machine prices, odds/weights and Style pity are deliberately null/unsettled; this file is not read by runtime, validator, simulator or UI. Tests pin its trial tables to the engine fixture so drift is visible.
- New `tests/gacha.test.ts`: **28 tests pass**. Full `npm run check` exit0 **76 files / 915 tests** (+1 file/+28 tests); typecheck exit0; existing validation/schema/Bible/format/skills unchanged. No live content, save schema, Player, UI, price, reward approval or owner save changed.

## Reducer semantics

1. **Inputs:** trusted versioned policy (numbers), versioned catalog (stable reward ids, rarity, explicit Human approval evidence and `onSale` flag by machine/pool), current additive gacha state, set of owned stable reward ids, tender request and caller-owned deterministic RNG. The future content adapter must supply real approved IDs; tests use clearly synthetic `curlet/pipkin/...` fixture entries only in memory. Candidate document is not a catalog.
2. **Fail closed before RNG/tender:** invalid schema/policy, unknown machine/pool, unapproved/missing price, `onSale !== true`, any positive-weight rarity lacking an approved exact entry, or blank/non-approved registry evidence denies. `dewCost:null` is unavailable. Approval status alone without non-blank registry is insufficient. A sealed pool is not made sellable by the engine. Live Habitat/Style capsules remain locked by BL-0015.
3. **Tender:** ticket mode consumes one ticket for that machine and returns `dewDelta:0`; empty tickets deny without RNG. Dew mode checks finite `dewBalance >= dewCost`; a successful draw returns negative `dewDelta` for the caller to commit atomically with returned state and reward grant; insufficient/NaN dew denies without RNG. Engine does not mutate live Dew/points and adds no direct currency to saves.
4. **Rarity/pity:** rarities have explicit low→high order. Each tracked tier counter is draws since that tier-or-higher. At `since+1 >= threshold` this draw is due; if several tiers are due the highest tier wins. The weighted choice is restricted to positive-weight rarities at or above the forced floor. Therefore habitat draw10 without rare+ yields rare-or-better, draw20 yields epic-or-better, draw60 yields legendary; creature draw20 yields epic-or-better, draw60 yields legendary. **At a due floor this engine renormalizes base weights only across allowed tiers at or above the floor** (e.g. forced epic can still upgrade naturally to legendary by their relative base weights). The R03 simulator instead rolled full natural weights and upgraded a result below the floor; conditional higher-tier odds during pity can differ. Do not cite R03 balance figures as calibration evidence for adopting this reducer until the simulator/model is reconciled with the approved policy. A higher-tier result resets its own and all lower tracked counters; lower results never reset higher counters. Ordinary weighted results obey the same reset rules.
5. **Reward:** within the rolled rarity, only eligible approved entries of that pool compete. With `newFirst:true`, if any unowned eligible entry exists in that rarity it is chosen uniformly among missing entries; otherwise duplicates compete. This never upgrades rarity or crosses themes merely to find something new. `newFirst:false` is supported/tested as policy. Outcome rarity and reward are decided together in the same call (future adapter persists at purchase/receipt time, not hatch reveal).
6. **Duplicate Stardust:** if the chosen stable id is already owned, returns exactly trial table common1/uncommon2/rare4/epic10/legendary25 to the new state; new rewards return zero. Duplicate return is recorded in outcome history. No near-miss, streak manipulation, hidden weight or fake animation delay exists in the reducer.
7. **Exchange sink:** `exchangeStardust(policy,state,rarity)` deducts exactly trial cost common10/uncommon20/rare40/epic100/legendary250; one short/unknown denies immutably. It settles only the wallet. **The caller must grant the chosen approved reward and persist both through the same durable transaction receipt in the future adapter; this round does not expose exchange UI or grant any item.**
8. **Persistence:** returned state is a new object; inputs are not mutated (tested snapshot). State carries schemaVersion1, stardust, tickets per machine, counters keyed machineId for machine scope or `machineId:poolId` for theme scope, bounded newest history, monotonic nextSeq. History drops oldest beyond `historyLimit`; test reloads JSON and resumes seq/counters/Stardust. `normalizeGachaState` sanitizes malformed/missing fields to empty/zero, never invents balances. `normalizeGachaState` is only a defensive in-memory normalizer, not a SaveState migration: wiring into SaveState/parseSave/atomic Player receipts is still pending.
9. **Disclosure:** `gachaDisclosure(policy,state,machineId,poolId)` computes base rarity percentages from the same positive weights and returns pity thresholds, at-most remaining draws (`max(1,threshold-current)`) and newFirst. It does not claim conditional draw odds beyond guarantees. Live Shop shows none of this yet because no new machine is live.

## Trial policy table (candidate only — Human approval pending)

| Dimension | Trial direction | Engine support | Live now? |
|---|---|---|---|
| Rarity tiers | common → legendary five-tier naming in candidate doc | Generic ordered strings, no hard-coded names | No new odds |
| Creature pity | epic-or-better ≤20, legendary ≤60 | Generic tracked thresholds; boundary tests exact | No |
| Habitat pity | per chosen theme rare+≤10, epic+≤20, legendary≤60 | Theme-scoped keys + independent-theme test | No |
| Style pity | not settled in approved direction | Optional generic thresholds; candidate null | No |
| First-new | protect unowned within rolled rarity | Config flag, tested positive/negative and no cross-rarity upgrade | Not active |
| Duplicate Stardust | 1/2/4/10/25 | Exact table tests per rarity; auto-return tracked | No Stardust balance in live save |
| Exchange costs | 10/20/40/100/250 | Exact deduction/insufficient tests; caller grants reward | No UI/grants |
| Tickets | machine ticket count | Grant helper, decrement, denial tests | No ticket issuance/pricing |
| Prices/odds weights | **unsettled** | Required finite dew price + positive weights to draw; candidate intentionally null | No |
| Legacy colour reroll | owner decision pending | Neither called nor retired by module | Legacy live behavior unchanged |

## Explicitly still open for BL-0016 / P1

- Versioned R04 content schema/machine catalogs with real approved native creatures/theme-approved habitat rewards/style wardrobe, preserving live content validation and human approval gates. Do not copy synthetic fixture into approved content.
- Additive SaveState version integration (coordinated with BL-0017), migration default empty state, durable idempotent purchase/hatch/exchange receipt binding, rollback/no-grant-on-save-failure proofs and crash/reload tests in real Player/Ledger/Electron.
- Player-facing UI for machine selection/theme choice, normal/duplicate/pity flows, history, Stardust/ticket counts and disclosures matching the reducer; real captures pending. None claimed this round.
- Final human decisions on real prices/weights/pity, ticket acquisition/conversion, Style rules, retirement of legacy reroll. No new product behavior went live in this continuation.
- No Developer Tools/Art/balance approval changed; no external packages installed; no public push. Pure engine tests are fast Node tests, not packaged exe runtime for a live feature.


## Independent review — findings disposition (2026-12-17)

Independent read-only `gacha-reviewer` verified the canonical core path (no approval/price/on-sale bypass, RNG-on-denial, pity reset, first-new, duplicate-return or exchange-cost defect) and raised edge cases in malformed cached state. All were addressed before integration and regression-tested (25→28 tests):

- **Medium raw counter leak/null cached state:** `drawGacha` now normalizes into safe state first and returns `safeState.counters`; null/missing/malformed rows no longer throw or survive raw, including null input repro. RNG is still consulted only after catalog/tender validation; normalization happens before tender checks.
- **Low–Medium helpers/history:** `exchangeStardust` and `grantGachoTickets` normalize cached state; NaN/Infinity/null balances deny, fractional Stardust is floored to a safe integer before subtraction, missing tickets initialize safely. Policy-bound normalization caps history (tested500→100 newest) and floors `nextSeq` to the highest retained valid record, preventing sequence reuse. Malformed history rows are dropped.
- **Low prototype keys:** own-property lookup + safe key filtering make `__proto__`/`constructor`/`toString` unknown machine/pool IDs with zero RNG calls and no throw; disclosure returns null.
- **Minor denial label:** complete approved pool explicitly `onSale:false` now returns `unavailable`; missing approvals still return `no-approved-rewards`. No charge/roll on either.
- **Calibration caveat retained:** R03 conditional higher-tier odds during pity differ as noted above; this is a pre-live policy/simulation alignment task, not silent approval of numbers.

Reviewer did not edit files or run Electron/build (unwired pure module); root reran typecheck/full gates and all regressions independently.


## Continuation 06 — durable additive state landed

- `SaveState` now carries `gacha: GachaState`; `newSave` starts empty. Existing v4 saves parsed without the field gain an empty state while preserving points/receipts/collection. v3/v2/v1 migrations include it. The JSON version remains4 because the field is optional/additive on disk; old v4 readers ignore unknown passthrough fields. This is not the future combined R04/R05 schema revision.
- `parseSave` and `ensureCollection` normalize untrusted optional gacha data separately from core-save validation: corrupt/missing/negative/blank fields sanitize to safe defaults, prototype-chain keys are dropped, fractional balances floor, history is capped at trial100 with monotonic sequence floored from retained valid records. Bad gacha payload cannot reject the whole core save. No approval or default sale is created by presence of state.
- Real Player boot and a purchase commit preserve populated gacha state through receipt serialization/reload. `tests/gachaSave.test.ts` **5 tests**, including real `GamePlayer` + `Ledger` + commit hook; full gate **77 files / 920 tests**. Existing transactions10/player24/economy21 all still pass.
- **Still absent:** Player `drawGacha`/`exchangeStardust` API methods and durable opId receipts around them, approved live machine catalog mapping to actual rewards, grants, UI, ticket issuance. Engine reducer is not imported by Player/UI. New save field defaults empty and no live machine reads it. Build passes with new dist hashes; previously verified local portable ca9a87ea…d29acf predates this save-field build and is not claimed exact for continuation06.


## Continuation 09 — Player command layer landed (test-configured only)

- Optional `GamePlayerOptions.gacha` + `PlayerApi.gacha?.{draw,exchange}`; host must supply a structurally valid policy/catalog whose every approved entry has a valid `grant` resolved to an existing definition. Without it the property is undefined; shipping world passes none.
- Draw atomically debits Dew/ticket, updates gacha wallet/pity/history, grants a new/chosen tile/object/skin/creature, or credits only Stardust on duplicate. Exchange deducts exact Stardust then grants chosen approved material. Same-opId replay returns persisted outcome detail (`TransactionReceipt.detail` bounded8192) with no reroll/charge/grant; commit failure rolls back all and emits nothing.
- tests/gachaPlayer.test.ts7 tests with real Player/Ledger and synthetic catalog approval evidence; full78files/927tests, build exit0. No real catalog/UI/approval/host wiring yet; tests use real content definitions but synthetic registry evidence only in memory. Independent review of this slice still pending. Details QA_REPORT_2026-12-17_continuation09.


## Continuation 10 — independent Player slice review + remediation

Independent read-only reviewer found no shipping-runtime blocker (facade absent) but five defects in test-configured command layer: prototype-key grants could corrupt saves; inherited machine/pool names threw; oversized detail/fingerprints could exceed receipt schema; replay trusted arbitrary detail shape; duplicate ids/mismatched rarity/unknown kinds not strictly validated. Lead fixed all five in src/world/player.ts with own-property/bounded-id checks, unique ids across each machine, material-tier match, receipt size enforcement with rollback, and kind+shape validation on replay. tests/gachaPlayer.test.ts now **10/10 pass** including regressions for each finding; full check **78 files/930 tests**, build exit0 desktop-BoUhNNI3.js/performanceRuntime-DsG5E7bu.js. No live config/approval/UI. Independent re-review confirmed all F1–F5 fixed,10/10 tests, no remaining slice blocker; oldest opIds evicted at128-receipt cap can re-execute. See QA_REPORT_2026-12-17_continuation10.
