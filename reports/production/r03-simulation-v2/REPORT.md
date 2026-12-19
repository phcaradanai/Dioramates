# R03 / BL-0014 — Generous Economy reproducible seeded simulation

Generated 2026-12-17T05:42:13.228Z by `node tools/simulation/run-r03.ts` (Node v26.13.1). Runtime 137.7 s. **Evidence candidate only: the live economy was not modified and none of these numbers is production-locked.**

## 1. What was executed

- **Main matrix:** 96 evaluated configurations = 2 fixtures × {2, 4, 8, 16} play-hours/day × {collection-first, balanced, savings-creative, experience-first} × offline {none, 10%, 15%}. Each cell ran **10,000 independent seeds** (1..10000), horizon 365 simulated days. All 48 cells on the **SYNTHETIC full-base fixture** satisfy the ≥10,000-seed requirement; the same 48 cells were also run on the actual catalog snapshot derived from content/.
- **Sensitivity arms:** 8 separately hashed configurations at the diligent reference cell (synthetic full base, 8 h/day, collection-first, offline 15%), each on the same 10,000 seeds.
- **Candidate:** `tools/simulation/configs/generous-direction.candidate-r03-v2.json` — r03-candidate-v2.0.0, status `direction-candidate-not-live`, canonical SHA-256 `54fb922f2a4ac52ff16ea4211295e64c5d0e26328dd881864d1a7a6af6cfe6d2`, file SHA-256 `b7a11f3df1fd10c1ac0ec0fd8d8334fdc319061308e216bce7ef52acc4ca9140`.
- **Strategies:** `tools/simulation/configs/play-strategies.candidate-r03-v1.json` — r03-strategies-v1.0.0, `simulation-policy-assumptions-not-game-rules`, SHA-256 `686612be1af155d16c83ade02d5e0680ecafceab6478056cc8aac0bb91efeb33`.
- **Matrix:** `tools/simulation/configs/r03-matrix.v2.json` — r03-matrix-v2.0.0, file SHA-256 `63fedc8d51f46f04c2a03976c7d6c98a3fa4481dc148cb0acf0bce92bc485396`.
- **Deterministic results digest:** `b3ba6a61ca8484aaf99b1e7a1bb7790c9d36ec933bbba4b9fef1422bf22004aa` (SHA-256 of canonical result summaries with wall-clock timing removed). JSON evidence: [summary.json](summary.json). Exact rerun command from the repository root: `node tools/simulation/run-r03.ts`.

## 2. Fixtures — synthetic benchmark versus actual catalog snapshot

### 2.1 SYNTHETIC full-base fixture (primary benchmark; not playable content)

**SYNTHETIC full-base fixture v1 (60 native variants / 18 themes / 162 unique tiles / 36 active tiles / 12 active creatures)** — fingerprint `93aae2a879cc74b2bd7885860bd6b846868ec93cfaf2b03ea43fc215bb5c54fb`.

> SYNTHETIC: assumes a complete 60-variant native creature base, 18 fully reward-bound themes with 9 unique tiles each, 36 placeable active tiles and 12 active creatures. The 8 currently provisional Grubbin designs are NOT treated as approved; the 60-variant rarity distribution is copied from the full native design registry only as a synthetic fixture shape. Synthetic style/wardrobe count is an explicit extrapolation (see style.basis). No row from this fixture is evidence about live obtainability.

### 2.2 Actual catalog snapshot (real counts read from content/ at run time)

**ACTUAL catalog snapshot read from content/ (2026-12-16): 52 human-approved native variants + currently acquirable rewards under legacy eligibility rules** — fingerprint `35e10171d0ffc081779a55420fed6e0b46b9a3cc430f63103109fb27b9749c20`.

> ACTUAL content snapshot, not synthetic data: 60 registered native designs = 52 human-approved + 8 provisional Grubbin. Only the 52 approved variants enter the modeled creature pool. The 8 currently acquirable skins are 7 playable + 1 provisional; all 18 currently eligible habitat rewards are provisional and exposed only because the legacy rule is status !== planned. This fixture describes what current content would yield under candidate mechanics; it is NOT approval to sell provisional rewards (BL-0015). Actual rewards are not reward-bound per theme, so they are modeled as one compatibility pool.

**Pinned actual counts from this run:**

| Catalog fact | Observed value |
| --- | --- |
| Registered native designs | 60 |
| Human-approved native variants (modeled creature pool) | 52 — C/U/R/E/L 18/12/9/7/6 |
| Provisional native variants excluded from paid pool | 8 — GRU-001, GRU-002, GRU-003, GRU-004, GRU-005, GRU-006, GRU-007, GRU-008 |
| Approved variants by family | curlet:10, pipkin:9, puddlim:9, cinderpuff:8, nimbus:8, noctule:8, grubbin:0 |
| Authored habitat theme definitions | 18 (playable 1, provisional 1, planned 16) × 9 logical tiles = 162 logical entries; reward-bound 18-theme pools: 0 |
| Currently eligible habitat capsule rewards under legacy status rule | 18 = 9 tile rewards + 9 object rewards; all provisional: true |
| Currently acquirable style/skins under legacy bound rule | 8 of 60 authored (playable 7, planned 52, provisional 1); eligible by rarity C/U/R/E/L 2/2/2/1/1 |
| Live economy default (untouched) | meta v2 provisional; base 10/min nominal; multipliers 1/1.25/1.6/2.2/3; eggs meadow_egg 40, gilded_egg 120; capsules habitat 240, style 150; offline 0.5 × cap 8h; source hashes recorded in JSON |

**Synthetic full-base counts checked by tests and run:** 60 native variants (21/14/10/8/7), 18 themes × 9 tiles = 162 unique tiles (tier composition 3C/2U/2R/1E/1L per theme), 36 active tiles, 12 active creatures. The synthetic style count of 60 is an explicit stress assumption, not a direction target; headline results therefore also report the direction-enumerated **core** excluding styles.

## 3. Model and assumptions

### 3.1 Candidate values from the approved direction / trial configuration

| Variable | Modeled candidate value | Status |
| --- | --- | --- |
| Common income reference | 300 Dew/hour per active common creature | Approved direction trial value (not locked) |
| Rarity multipliers | C/U/R/E/L = 1 / 1.05 / 1.1 / 1.2 / 1.3 applied to each active creature by rarity | Approved direction trial value |
| Income shares | passive 75% / activity 15% / harmony 7% / lucky 3% as components of the 300 reference, never additive on top | Trial shares + stochastic realization assumption |
| Machine prices | Creature Egg 600; Habitat Capsule 420; Style Capsule 600 | Approved trial values |
| Drop rarity weights C/U/R/E/L | 50 / 28 / 15 / 6 / 1 (%) on each machine | Approved trial values |
| Creature pity | epic+ at 20th consecutive miss; legendary at 60th consecutive miss | Approved trial values; hard-guarantee semantics are a model assumption |
| Habitat pity (per selected theme) | rare+ at 10; epic+ at 20; legendary at 60; counters reset by qualifying/higher hits, legendary priority | Approved trial values; hard-guarantee semantics model assumption |
| Style pity | none (the plan lists trial pity for creature and habitat only) | Absence of trial value |
| Duplicate Stardust return C/U/R/E/L | 1 / 2 / 4 / 10 / 25 | Approved trial values; Stardust naming provisional |
| Exchange cost C/U/R/E/L | 10 / 20 / 40 / 100 / 250 | Approved trial values |
| Offline trial range | evaluated at none (0%), 10%, and 15% | Approved trial range; 0 is the without-offline arm |
| Experience trial prices | Picnic 1500; Garden party 3000; Birthday 5000; Blossom festival 8000; Lantern festival 12000; Stargazing night 15000; Grand festival 30000 | Approved plan trial examples (not locked) |

### 3.2 Explicit modeling assumptions for values the approved direction does not specify

- **No double counting:** each active creature contributes `commonPerHour × rarityMultiplier` awake Dew/hour in expectation. Only the highest-multiplier owned creatures up to usable active slots produce. MODEL ASSUMPTION: passive+activity+harmony (97%) are paid deterministically per awake hour; the 3% lucky share is realized as a mean-preserving windfall: each awake hour has a 3% chance to pay one extra hour of the current roster rate. Expected awake income therefore equals commonPerHour × sum(active rarity multipliers), and the 75/15/7/3 shares are components of the 300 reference, never added on top. The 'deterministic' mode (sensitivity) pays the full 100% every awake hour with no lucky event variance. Offline income uses the expected full rate × offlineEfficiency, not the lucky draw.
- **Offline:** MODEL ASSUMPTION: offlineEfficiency is an evaluated trial range (0, 0.10, 0.15). Baseline 0.15 has no cap beyond actual hours away; null means min(gap, actual gap). Legacy 8 h cap is tested only as a sensitivity arm. Offline income uses expected full current hourly roster rate × efficiency. The 24−playHours remainder of each simulated day is offline.
- **Selection and duplicates:** One rarity roll per paid pull. If the rolled rarity still has missing collectibles in that machine's selected pool, one missing item of that rarity is granted uniformly. Only after that rarity tier is complete does a further hit become a duplicate returning Stardust. Habitat draws resolve inside the selected theme; the simulated player works themes sequentially and never switches before the current theme is complete. Style has no approved trial pity in the plan and therefore has none here. Duplicate returns feed Stardust; exchanging does not consume a pull or add a duplicate. MODEL POLICY: Stardust can redeem any missing collectible of the chosen rarity at the trial cost. The simulated player targets the highest-priority rarity that still has any missing item; it saves dust until that rarity's cost is affordable instead of spending on lower tiers. Within a rarity it chooses the first machine in machinePriority that misses an item, then the earliest theme. Stardust has no other sink in this model. Disabled in one sensitivity arm.
- **Expansion (unapproved price mapping):** TRIAL SCHEDULE, BUNDLED PER PLOT (Continuation 17, unapproved) — the isolated trial profile sells each awake spot separately in order (slots 2..12: 60, 90, 100, 120, 140, 200, 260, 320, 400, 500, 710; starting entitlement 1, a completed 3x3 plot supports 3 spots). The engine models three plot packages, so each package costs the exact sum of its slot prices: slots 2-6 = 510, slots 7-9 = 780, slots 10-12 = 1,610 (total 2,900). Bundling only delays the earliest spots slightly; it does not change the total. Plot growth has NO separate fee in this model (MODEL ASSUMPTION; plot fees unapproved). costScale arms (0, 4, 16) still test fee uncertainty. A strategy buys the next sequential tier as soon as its spendable Dew wallet covers cost × costScale, before considering gacha pulls in that hour. Expansion is never bought from ring-fenced savings/optional funds. MODEL ASSUMPTION: the player already owns 9 placed starter tiles. Every habitat draw or Stardust exchange that resolves to a tile reward gives one placeable copy and is placed immediately while a purchased tile slot is free; decorative object rewards do not occupy a tile. Completed plots = floor(active placed tiles / 9). The ceiling of supported active creatures is 3 × completed plots; usable active creature slots = min(purchased active slots, ceiling). Starting state: 9 placed tiles, 1 purchased/usable slot, starter creature active. 36 active tiles requires the third package and 36 total tile copies. This is a simplified growth model, not the R05 implementation contract.
- **Optional spending:** Optional sinks: experience prices below are the approved plan's TRIAL EXAMPLES (not locked); creative-duplicate ladder prices are simulation-only illustrations. Ring-fence shares live in the strategies config and are player-archetype assumptions, not game rules. Menus cycle in fixed order; an optional fund buys its next item whenever it can afford it. Ring-fence shares: Collection-first optional 0% + savings 0% (creature-first); Balanced optional 10% + savings 5% (interleaved); Savings + creative optional 10% + savings 25% (creature-first); Experience-first optional 30% + savings 5% (interleaved). Savings are deliberately never spent by those archetypes and remain in final balances.
- **Gacha outcome semantics:** one rarity roll per paid pull using the weights above; natural high rarity results reset lower pity counters. At a hard threshold the qualifying minimum tier is granted unless the natural roll is already higher; all lower applicable counters reset. Creature pity counts misses of epic+ / legendary; habitat counters reset when the simulated player moves to another selected theme. These boundary semantics are contract proposals for BL-0016, not approved implementation details.

## 4. Main results — SYNTHETIC full-base fixture (primary ≥10k-seed matrix)

**Primary goal** = all 60 variants + all 162 unique tiles + the synthetic 60-style wardrobe + 36 placed active tiles + 12 active creatures. Completion day is fractional (day 1 begins at 0; an end-of-hour purchase at hour h on day d is day d−1+h/24). Percentiles cover completed runs; every cell reached 100% unless a Completed value below says otherwise.

### 4.1 Completion distributions

| Play h/day | Strategy | Offline | N | Completed | P10 d | P50 d | P90 d | P95 d | P99 d | By day 30 | Core P50 d |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | Collection-first | none (0%) | 10000 | 100.0% | 123.04 | 140.04 | 154.08 | 158.04 | 165.08 | 0.0% | 107.08 |
| 2 | Collection-first | 10% | 10000 | 100.0% | 60.04 | 68.04 | 75.04 | 76.08 | 80.04 | 0.0% | 53.04 |
| 2 | Collection-first | 15% | 10000 | 100.0% | 48.04 | 54.04 | 59.08 | 61.04 | 63.04 | 0.0% | 42.04 |
| 2 | Balanced | none (0%) | 10000 | 100.0% | 108.08 | 126.08 | 144.04 | 149.08 | 159.08 | 0.0% | 116.04 |
| 2 | Balanced | 10% | 10000 | 100.0% | 53.04 | 62.04 | 70.04 | 73.04 | 77.04 | 0.0% | 57.04 |
| 2 | Balanced | 15% | 10000 | 100.0% | 43.04 | 50.04 | 57.04 | 59.04 | 62.04 | 0.0% | 46.04 |
| 2 | Savings + creative | none (0%) | 10000 | 100.0% | 190.04 | 216.04 | 237.08 | 243.08 | 254.08 | 0.0% | 166.04 |
| 2 | Savings + creative | 10% | 10000 | 100.0% | 91.04 | 103.04 | 113.08 | 116.08 | 121.04 | 0.0% | 80.04 |
| 2 | Savings + creative | 15% | 10000 | 100.0% | 72.04 | 82.04 | 90.08 | 93.04 | 96.04 | 0.0% | 63.08 |
| 2 | Experience-first | none (0%) | 10000 | 100.0% | 142.04 | 165.08 | 188.08 | 195.04 | 208.04 | 0.0% | 151.08 |
| 2 | Experience-first | 10% | 10000 | 100.0% | 69.04 | 80.04 | 91.04 | 94.08 | 100.04 | 0.0% | 73.04 |
| 2 | Experience-first | 15% | 10000 | 100.0% | 54.04 | 63.04 | 72.04 | 75.04 | 79.08 | 0.0% | 58.04 |
| 4 | Collection-first | none (0%) | 10000 | 100.0% | 61.13 | 70.04 | 77.08 | 79.04 | 82.17 | 0.0% | 53.17 |
| 4 | Collection-first | 10% | 10000 | 100.0% | 41.08 | 47.04 | 52.04 | 53.04 | 55.08 | 0.0% | 36.04 |
| 4 | Collection-first | 15% | 10000 | 100.0% | 35.17 | 40.13 | 44.17 | 46.04 | 47.17 | 0.2% | 31.08 |
| 4 | Balanced | none (0%) | 10000 | 100.0% | 54.08 | 63.08 | 72.04 | 74.17 | 79.17 | 0.0% | 58.04 |
| 4 | Balanced | 10% | 10000 | 100.0% | 37.04 | 43.04 | 49.04 | 50.13 | 53.04 | 0.1% | 39.08 |
| 4 | Balanced | 15% | 10000 | 100.0% | 32.04 | 37.04 | 42.04 | 43.13 | 46.08 | 3.5% | 34.04 |
| 4 | Savings + creative | none (0%) | 10000 | 100.0% | 95.04 | 108.04 | 118.17 | 121.17 | 127.08 | 0.0% | 83.04 |
| 4 | Savings + creative | 10% | 10000 | 100.0% | 64.04 | 72.13 | 80.04 | 82.04 | 85.13 | 0.0% | 56.04 |
| 4 | Savings + creative | 15% | 10000 | 100.0% | 55.04 | 62.13 | 68.17 | 70.08 | 73.08 | 0.0% | 48.04 |
| 4 | Experience-first | none (0%) | 10000 | 100.0% | 71.04 | 82.17 | 94.08 | 97.13 | 104.04 | 0.0% | 75.17 |
| 4 | Experience-first | 10% | 10000 | 100.0% | 48.04 | 56.04 | 63.13 | 65.17 | 69.17 | 0.0% | 51.04 |
| 4 | Experience-first | 15% | 10000 | 100.0% | 41.17 | 48.08 | 55.04 | 57.04 | 60.08 | 0.0% | 44.08 |
| 8 | Collection-first | none (0%) | 10000 | 100.0% | 30.29 | 35.04 | 38.25 | 39.21 | 41.17 | 6.6% | 26.33 |
| 8 | Collection-first | 10% | 10000 | 100.0% | 25.33 | 29.13 | 32.13 | 33.04 | 34.17 | 59.5% | 22.25 |
| 8 | Collection-first | 15% | 10000 | 100.0% | 23.33 | 27.04 | 29.33 | 30.21 | 32.04 | 90.3% | 21.04 |
| 8 | Balanced | none (0%) | 10000 | 100.0% | 27.08 | 31.25 | 36.04 | 37.17 | 39.33 | 31.0% | 29.04 |
| 8 | Balanced | 10% | 10000 | 100.0% | 22.33 | 26.25 | 30.08 | 31.13 | 33.17 | 87.9% | 24.13 |
| 8 | Balanced | 15% | 10000 | 100.0% | 21.04 | 24.21 | 28.04 | 29.04 | 30.25 | 97.7% | 22.21 |
| 8 | Savings + creative | none (0%) | 10000 | 100.0% | 47.21 | 54.04 | 59.17 | 60.33 | 63.25 | 0.0% | 41.21 |
| 8 | Savings + creative | 10% | 10000 | 100.0% | 39.25 | 45.04 | 49.29 | 51.04 | 53.04 | 0.0% | 34.29 |
| 8 | Savings + creative | 15% | 10000 | 100.0% | 36.29 | 41.29 | 46.04 | 47.04 | 49.04 | 0.1% | 32.04 |
| 8 | Experience-first | none (0%) | 10000 | 100.0% | 35.21 | 41.17 | 47.08 | 48.29 | 52.04 | 0.5% | 37.33 |
| 8 | Experience-first | 10% | 10000 | 100.0% | 29.29 | 34.29 | 39.21 | 41.04 | 43.21 | 10.5% | 31.29 |
| 8 | Experience-first | 15% | 10000 | 100.0% | 27.17 | 32.04 | 36.21 | 37.33 | 40.13 | 26.6% | 29.17 |
| 16 | Collection-first | none (0%) | 10000 | 100.0% | 15.29 | 17.38 | 19.25 | 19.54 | 20.50 | 100.0% | 13.33 |
| 16 | Collection-first | 10% | 10000 | 100.0% | 14.50 | 16.50 | 18.29 | 18.63 | 19.46 | 100.0% | 12.63 |
| 16 | Collection-first | 15% | 10000 | 100.0% | 14.29 | 16.25 | 18.04 | 18.33 | 19.21 | 100.0% | 12.42 |
| 16 | Balanced | none (0%) | 10000 | 100.0% | 13.42 | 15.58 | 18.04 | 18.50 | 19.67 | 100.0% | 14.38 |
| 16 | Balanced | 10% | 10000 | 100.0% | 13.04 | 15.13 | 17.17 | 17.63 | 19.04 | 100.0% | 13.63 |
| 16 | Balanced | 15% | 10000 | 100.0% | 12.50 | 14.58 | 16.63 | 17.33 | 18.42 | 100.0% | 13.42 |
| 16 | Savings + creative | none (0%) | 10000 | 100.0% | 23.54 | 27.04 | 29.50 | 30.33 | 31.58 | 92.2% | 20.54 |
| 16 | Savings + creative | 10% | 10000 | 100.0% | 22.42 | 25.50 | 28.21 | 29.04 | 30.21 | 98.4% | 19.54 |
| 16 | Savings + creative | 15% | 10000 | 100.0% | 22.04 | 25.08 | 27.50 | 28.25 | 29.46 | 99.4% | 19.25 |
| 16 | Experience-first | none (0%) | 10000 | 100.0% | 17.54 | 20.50 | 23.42 | 24.29 | 26.04 | 100.0% | 18.67 |
| 16 | Experience-first | 10% | 10000 | 100.0% | 16.63 | 19.54 | 22.33 | 23.21 | 24.50 | 100.0% | 18.04 |
| 16 | Experience-first | 15% | 10000 | 100.0% | 16.42 | 19.25 | 22.04 | 22.50 | 24.17 | 100.0% | 17.50 |

### 4.2 Pulls, duplicates, Stardust, earned/spent and final balances

| Play h/day | Strategy | Offline | Pulls mean | Duplicates mean | Duplicate rate | Stardust earned / spent | Exchanges mean | Lifetime earned P50 | Final Dew balance P10 / P50 / P90 | Offline share of income | Savings / optional left mean |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | Collection-first | none (0%) | 1457.2 | 1195.6 | 82.0% | 2661.0 / 2594.8 | 10.38 | 753,003 | 458 / 2,298 / 4,092 | 0.0% | 0 / 0 |
| 2 | Collection-first | 10% | 1456.5 | 1194.9 | 82.0% | 2659.4 / 2592.3 | 10.37 | 755,832 | 920 / 4,986 / 12,577 | 52.4% | 0 / 0 |
| 2 | Collection-first | 15% | 1458.3 | 1196.6 | 82.1% | 2663.0 / 2597.7 | 10.39 | 758,868 | 1,268 / 7,670 / 17,075 | 62.3% | 0 / 0 |
| 2 | Balanced | none (0%) | 1616.6 | 1356.4 | 83.9% | 3013.8 / 2939.3 | 11.79 | 1,007,867 | 46,947 / 57,515 / 68,235 | 0.0% | 50,336 / 5,549 |
| 2 | Balanced | 10% | 1614.5 | 1354.3 | 83.9% | 3008.6 / 2936.2 | 11.78 | 1,011,052 | 49,720 / 60,960 / 73,118 | 52.4% | 50,443 / 5,627 |
| 2 | Balanced | 15% | 1616.5 | 1356.3 | 83.9% | 3013.0 / 2940.5 | 11.80 | 1,013,984 | 50,879 / 63,251 / 76,353 | 62.3% | 50,631 / 5,815 |
| 2 | Savings + creative | none (0%) | 1457.3 | 1195.7 | 82.0% | 2661.7 / 2596.7 | 10.39 | 1,155,300 | 254,462 / 290,746 / 330,473 | 0.0% | 289,909 / 450 |
| 2 | Savings + creative | 10% | 1456.7 | 1195.1 | 82.0% | 2660.3 / 2593.7 | 10.38 | 1,159,435 | 257,715 / 294,180 / 333,552 | 52.4% | 290,708 / 449 |
| 2 | Savings + creative | 15% | 1457.1 | 1195.5 | 82.0% | 2661.0 / 2593.8 | 10.38 | 1,161,396 | 259,569 / 296,284 / 336,112 | 62.3% | 291,388 / 444 |
| 2 | Experience-first | none (0%) | 1617.3 | 1357.1 | 83.9% | 3015.4 / 2942.1 | 11.80 | 1,317,024 | 63,280 / 75,893 / 91,874 | 0.0% | 65,832 / 9,247 |
| 2 | Experience-first | 10% | 1616.4 | 1356.1 | 83.9% | 3012.8 / 2939.9 | 11.80 | 1,320,876 | 65,059 / 78,197 / 94,589 | 52.4% | 65,981 / 9,125 |
| 2 | Experience-first | 15% | 1614.8 | 1354.6 | 83.9% | 3009.5 / 2937.8 | 11.79 | 1,321,658 | 65,684 / 79,767 / 96,166 | 62.3% | 65,999 / 9,050 |
| 4 | Collection-first | none (0%) | 1457.2 | 1195.6 | 82.0% | 2661.0 / 2594.8 | 10.38 | 753,003 | 458 / 2,298 / 4,092 | 0.0% | 0 / 0 |
| 4 | Collection-first | 10% | 1457.5 | 1195.8 | 82.0% | 2661.2 / 2594.4 | 10.38 | 754,757 | 697 / 3,396 / 10,878 | 33.4% | 0 / 0 |
| 4 | Collection-first | 15% | 1457.7 | 1196.1 | 82.1% | 2662.4 / 2596.5 | 10.39 | 756,781 | 787 / 3,968 / 15,063 | 43.0% | 0 / 0 |
| 4 | Balanced | none (0%) | 1616.6 | 1356.4 | 83.9% | 3013.8 / 2939.3 | 11.79 | 1,007,867 | 46,947 / 57,515 / 68,235 | 0.0% | 50,336 / 5,549 |
| 4 | Balanced | 10% | 1615.4 | 1355.2 | 83.9% | 3010.3 / 2938.4 | 11.79 | 1,009,475 | 48,640 / 59,718 / 71,530 | 33.4% | 50,409 / 5,621 |
| 4 | Balanced | 15% | 1615.5 | 1355.3 | 83.9% | 3010.6 / 2937.2 | 11.79 | 1,009,200 | 49,199 / 60,896 / 74,015 | 42.9% | 50,489 / 5,541 |
| 4 | Savings + creative | none (0%) | 1457.3 | 1195.7 | 82.0% | 2661.7 / 2596.7 | 10.39 | 1,155,300 | 254,462 / 290,746 / 330,473 | 0.0% | 289,909 / 450 |
| 4 | Savings + creative | 10% | 1457.0 | 1195.4 | 82.0% | 2661.2 / 2595.6 | 10.38 | 1,156,649 | 256,053 / 292,702 / 333,482 | 33.3% | 290,417 / 447 |
| 4 | Savings + creative | 15% | 1457.3 | 1195.7 | 82.0% | 2661.5 / 2594.4 | 10.38 | 1,161,117 | 257,307 / 294,663 / 333,967 | 42.9% | 290,869 / 451 |
| 4 | Experience-first | none (0%) | 1617.3 | 1357.1 | 83.9% | 3015.4 / 2942.1 | 11.80 | 1,317,024 | 63,280 / 75,893 / 91,874 | 0.0% | 65,832 / 9,247 |
| 4 | Experience-first | 10% | 1614.9 | 1354.6 | 83.9% | 3009.4 / 2938.1 | 11.79 | 1,317,361 | 64,317 / 77,416 / 93,311 | 33.3% | 65,845 / 9,300 |
| 4 | Experience-first | 15% | 1615.8 | 1355.6 | 83.9% | 3011.1 / 2938.6 | 11.79 | 1,319,740 | 64,878 / 78,422 / 94,792 | 42.9% | 65,946 / 9,126 |
| 8 | Collection-first | none (0%) | 1457.2 | 1195.6 | 82.0% | 2661.0 / 2594.8 | 10.38 | 753,003 | 458 / 2,298 / 4,092 | 0.0% | 0 / 0 |
| 8 | Collection-first | 10% | 1457.4 | 1195.7 | 82.0% | 2661.6 / 2595.7 | 10.38 | 753,529 | 544 / 2,687 / 7,720 | 16.7% | 0 / 0 |
| 8 | Collection-first | 15% | 1455.9 | 1194.3 | 82.0% | 2658.5 / 2593.6 | 10.38 | 752,856 | 601 / 2,939 / 10,637 | 23.1% | 0 / 0 |
| 8 | Balanced | none (0%) | 1616.6 | 1356.4 | 83.9% | 3013.8 / 2939.3 | 11.79 | 1,007,867 | 46,947 / 57,515 / 68,235 | 0.0% | 50,336 / 5,549 |
| 8 | Balanced | 10% | 1615.7 | 1355.5 | 83.9% | 3012.1 / 2939.6 | 11.81 | 1,009,021 | 47,795 / 58,270 / 69,739 | 16.7% | 50,350 / 5,625 |
| 8 | Balanced | 15% | 1614.6 | 1354.4 | 83.9% | 3008.8 / 2935.5 | 11.79 | 1,006,166 | 48,009 / 58,804 / 71,213 | 23.1% | 50,350 / 5,602 |
| 8 | Savings + creative | none (0%) | 1457.3 | 1195.7 | 82.0% | 2661.7 / 2596.7 | 10.39 | 1,155,300 | 254,462 / 290,746 / 330,473 | 0.0% | 289,909 / 450 |
| 8 | Savings + creative | 10% | 1457.1 | 1195.5 | 82.0% | 2660.9 / 2594.4 | 10.38 | 1,156,366 | 254,943 / 291,676 / 331,159 | 16.7% | 290,150 / 454 |
| 8 | Savings + creative | 15% | 1456.8 | 1195.2 | 82.0% | 2660.6 / 2594.1 | 10.38 | 1,155,345 | 256,127 / 292,017 / 332,461 | 23.1% | 290,274 / 450 |
| 8 | Experience-first | none (0%) | 1617.3 | 1357.1 | 83.9% | 3015.4 / 2942.1 | 11.80 | 1,317,024 | 63,280 / 75,893 / 91,874 | 0.0% | 65,832 / 9,247 |
| 8 | Experience-first | 10% | 1618.5 | 1358.3 | 83.9% | 3018.7 / 2947.6 | 11.83 | 1,320,323 | 63,817 / 76,663 / 92,348 | 16.7% | 65,929 / 9,196 |
| 8 | Experience-first | 15% | 1615.3 | 1355.1 | 83.9% | 3010.7 / 2938.8 | 11.79 | 1,318,111 | 63,718 / 77,258 / 93,232 | 23.1% | 65,824 / 9,300 |
| 16 | Collection-first | none (0%) | 1457.2 | 1195.6 | 82.0% | 2661.0 / 2594.8 | 10.38 | 753,003 | 458 / 2,298 / 4,092 | 0.0% | 0 / 0 |
| 16 | Collection-first | 10% | 1457.3 | 1195.7 | 82.0% | 2661.6 / 2594.1 | 10.38 | 751,799 | 483 / 2,386 / 4,279 | 4.7% | 0 / 0 |
| 16 | Collection-first | 15% | 1457.9 | 1196.3 | 82.1% | 2662.8 / 2596.8 | 10.39 | 752,410 | 493 / 2,495 / 4,436 | 6.9% | 0 / 0 |
| 16 | Balanced | none (0%) | 1616.6 | 1356.4 | 83.9% | 3013.8 / 2939.3 | 11.79 | 1,007,867 | 46,947 / 57,515 / 68,235 | 0.0% | 50,336 / 5,549 |
| 16 | Balanced | 10% | 1615.4 | 1355.2 | 83.9% | 3010.8 / 2937.5 | 11.79 | 1,007,434 | 47,034 / 57,682 / 68,734 | 4.7% | 50,309 / 5,566 |
| 16 | Balanced | 15% | 1616.4 | 1356.2 | 83.9% | 3013.3 / 2941.1 | 11.80 | 1,005,773 | 47,189 / 57,868 / 68,470 | 6.9% | 50,334 / 5,536 |
| 16 | Savings + creative | none (0%) | 1457.3 | 1195.7 | 82.0% | 2661.7 / 2596.7 | 10.39 | 1,155,300 | 254,462 / 290,746 / 330,473 | 0.0% | 289,909 / 450 |
| 16 | Savings + creative | 10% | 1455.5 | 1193.8 | 82.0% | 2657.3 / 2592.9 | 10.37 | 1,154,392 | 254,644 / 290,597 / 330,809 | 4.8% | 289,588 / 449 |
| 16 | Savings + creative | 15% | 1457.0 | 1195.4 | 82.0% | 2661.3 / 2594.7 | 10.38 | 1,155,238 | 255,017 / 291,083 / 330,430 | 7.0% | 289,944 / 453 |
| 16 | Experience-first | none (0%) | 1617.3 | 1357.1 | 83.9% | 3015.4 / 2942.1 | 11.80 | 1,317,024 | 63,280 / 75,893 / 91,874 | 0.0% | 65,832 / 9,247 |
| 16 | Experience-first | 10% | 1615.2 | 1354.9 | 83.9% | 3010.5 / 2938.4 | 11.79 | 1,317,398 | 62,908 / 76,022 / 91,720 | 4.8% | 65,723 / 9,242 |
| 16 | Experience-first | 15% | 1616.0 | 1355.8 | 83.9% | 3012.6 / 2940.4 | 11.80 | 1,317,721 | 63,308 / 76,175 / 92,046 | 7.0% | 65,776 / 9,286 |

## 5. Actual catalog snapshot results (52 approved variants + currently acquirable rewards; not synthetic)

**Primary goal here** = own all 52 approved native variants + all 18 currently eligible habitat rewards + all 8 currently acquirable styles. Owning 18 rewards includes 9 decorative objects that do not occupy a tile; habitat copies from rolls can place tiles, so 36 placed tiles / 12 active creatures are tracked as capacity milestones rather than required for catalog completion. These numbers describe current content under candidate mechanics and are not approval to sell provisional rewards.

### 5.1 Completion distributions

| Play h/day | Strategy | Offline | N | Completed | P10 d | P50 d | P90 d | P95 d | P99 d | By day 30 | Core P50 d | Capacity reached |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | Collection-first | none (0%) | 10000 | 100.0% | 59.08 | 73.04 | 86.04 | 88.08 | 93.08 | 0.0% | 70.04 | 51.6% |
| 2 | Collection-first | 10% | 10000 | 100.0% | 30.04 | 36.04 | 42.04 | 43.08 | 45.08 | 9.9% | 34.08 | 51.5% |
| 2 | Collection-first | 15% | 10000 | 100.0% | 24.04 | 29.04 | 34.04 | 35.04 | 36.09 | 57.5% | 27.08 | 51.8% |
| 2 | Balanced | none (0%) | 10000 | 100.0% | 41.04 | 48.08 | 61.08 | 66.08 | 80.08 | 0.0% | 48.04 | 65.3% |
| 2 | Balanced | 10% | 10000 | 100.0% | 21.04 | 25.04 | 31.04 | 33.08 | 40.04 | 84.0% | 24.08 | 64.1% |
| 2 | Balanced | 15% | 10000 | 100.0% | 18.04 | 20.08 | 25.08 | 27.04 | 32.04 | 97.1% | 20.04 | 64.8% |
| 2 | Savings + creative | none (0%) | 10000 | 100.0% | 92.04 | 112.08 | 133.04 | 136.08 | 143.04 | 0.0% | 108.04 | 51.9% |
| 2 | Savings + creative | 10% | 10000 | 100.0% | 44.04 | 54.04 | 64.04 | 65.08 | 69.04 | 0.1% | 52.04 | 51.5% |
| 2 | Savings + creative | 15% | 10000 | 100.0% | 35.08 | 43.04 | 51.04 | 52.04 | 55.04 | 0.9% | 41.04 | 51.1% |
| 2 | Experience-first | none (0%) | 10000 | 100.0% | 53.08 | 63.04 | 80.04 | 86.04 | 104.04 | 0.0% | 62.08 | 65.1% |
| 2 | Experience-first | 10% | 10000 | 100.0% | 27.04 | 31.04 | 39.08 | 42.13 | 51.08 | 35.9% | 31.04 | 64.7% |
| 2 | Experience-first | 15% | 10000 | 100.0% | 21.04 | 25.04 | 31.04 | 33.04 | 40.04 | 83.9% | 24.08 | 65.5% |
| 4 | Collection-first | none (0%) | 10000 | 100.0% | 29.17 | 36.13 | 43.04 | 44.08 | 46.17 | 10.3% | 35.04 | 51.6% |
| 4 | Collection-first | 10% | 10000 | 100.0% | 20.04 | 24.13 | 29.04 | 30.04 | 31.13 | 94.4% | 23.13 | 51.9% |
| 4 | Collection-first | 15% | 10000 | 100.0% | 17.13 | 21.08 | 25.04 | 26.04 | 27.04 | 100.0% | 20.13 | 51.7% |
| 4 | Balanced | none (0%) | 10000 | 100.0% | 20.13 | 24.08 | 30.17 | 33.08 | 40.08 | 86.4% | 24.04 | 65.3% |
| 4 | Balanced | 10% | 10000 | 100.0% | 14.13 | 17.04 | 21.08 | 23.04 | 27.04 | 99.6% | 16.17 | 64.8% |
| 4 | Balanced | 15% | 10000 | 100.0% | 12.13 | 14.13 | 18.04 | 19.13 | 23.04 | 100.0% | 14.08 | 65.0% |
| 4 | Savings + creative | none (0%) | 10000 | 100.0% | 46.04 | 56.08 | 66.13 | 68.08 | 71.13 | 0.1% | 54.04 | 51.9% |
| 4 | Savings + creative | 10% | 10000 | 100.0% | 31.08 | 38.04 | 45.04 | 46.04 | 48.13 | 4.6% | 36.13 | 51.4% |
| 4 | Savings + creative | 15% | 10000 | 100.0% | 27.04 | 33.04 | 38.17 | 40.04 | 41.17 | 26.5% | 31.13 | 52.2% |
| 4 | Experience-first | none (0%) | 10000 | 100.0% | 26.17 | 31.13 | 40.04 | 43.04 | 52.04 | 36.0% | 31.08 | 65.1% |
| 4 | Experience-first | 10% | 10000 | 100.0% | 18.17 | 22.04 | 27.13 | 29.13 | 35.08 | 95.3% | 21.13 | 65.0% |
| 4 | Experience-first | 15% | 10000 | 100.0% | 16.13 | 19.04 | 24.04 | 25.17 | 30.08 | 98.6% | 19.04 | 64.7% |
| 8 | Collection-first | none (0%) | 10000 | 100.0% | 14.33 | 18.13 | 21.21 | 22.08 | 23.17 | 100.0% | 17.21 | 51.6% |
| 8 | Collection-first | 10% | 10000 | 100.0% | 12.25 | 15.13 | 18.04 | 18.25 | 19.25 | 100.0% | 14.29 | 51.8% |
| 8 | Collection-first | 15% | 10000 | 100.0% | 11.25 | 14.04 | 16.29 | 17.08 | 18.04 | 100.0% | 13.25 | 51.7% |
| 8 | Balanced | none (0%) | 10000 | 100.0% | 10.13 | 12.08 | 15.17 | 16.25 | 20.08 | 100.0% | 12.04 | 65.3% |
| 8 | Balanced | 10% | 10000 | 100.0% | 8.33 | 10.13 | 13.04 | 14.08 | 17.04 | 100.0% | 10.08 | 65.0% |
| 8 | Balanced | 15% | 10000 | 100.0% | 8.08 | 9.25 | 12.04 | 13.04 | 15.25 | 100.0% | 9.21 | 63.8% |
| 8 | Savings + creative | none (0%) | 10000 | 100.0% | 23.04 | 28.08 | 33.13 | 34.08 | 35.29 | 64.4% | 27.04 | 51.9% |
| 8 | Savings + creative | 10% | 10000 | 100.0% | 19.13 | 23.23 | 27.29 | 28.25 | 30.13 | 98.4% | 22.21 | 51.6% |
| 8 | Savings + creative | 15% | 10000 | 100.0% | 18.04 | 21.33 | 25.29 | 26.21 | 28.04 | 100.0% | 21.04 | 51.3% |
| 8 | Experience-first | none (0%) | 10000 | 100.0% | 13.17 | 15.29 | 20.04 | 21.21 | 26.04 | 99.7% | 15.25 | 65.1% |
| 8 | Experience-first | 10% | 10000 | 100.0% | 11.17 | 13.17 | 17.04 | 18.08 | 22.04 | 100.0% | 13.08 | 64.8% |
| 8 | Experience-first | 15% | 10000 | 100.0% | 10.25 | 12.17 | 15.29 | 16.33 | 20.08 | 100.0% | 12.13 | 64.8% |
| 16 | Collection-first | none (0%) | 10000 | 100.0% | 7.33 | 9.13 | 10.54 | 11.08 | 11.50 | 100.0% | 8.54 | 51.6% |
| 16 | Collection-first | 10% | 10000 | 100.0% | 7.08 | 8.50 | 10.21 | 10.42 | 11.13 | 100.0% | 8.25 | 52.3% |
| 16 | Collection-first | 15% | 10000 | 100.0% | 7.04 | 8.38 | 10.04 | 10.25 | 10.67 | 100.0% | 8.13 | 51.8% |
| 16 | Balanced | none (0%) | 10000 | 100.0% | 5.13 | 6.08 | 7.50 | 8.25 | 10.08 | 100.0% | 6.04 | 65.3% |
| 16 | Balanced | 10% | 10000 | 100.0% | 5.04 | 5.58 | 7.29 | 8.04 | 9.38 | 100.0% | 5.54 | 65.2% |
| 16 | Balanced | 15% | 10000 | 100.0% | 4.63 | 5.50 | 7.17 | 7.58 | 9.25 | 100.0% | 5.46 | 64.4% |
| 16 | Savings + creative | none (0%) | 10000 | 100.0% | 11.38 | 14.08 | 16.46 | 17.08 | 17.63 | 100.0% | 13.38 | 51.9% |
| 16 | Savings + creative | 10% | 10000 | 100.0% | 11.04 | 13.29 | 15.58 | 16.21 | 17.08 | 100.0% | 12.58 | 51.8% |
| 16 | Savings + creative | 15% | 10000 | 100.0% | 10.54 | 13.08 | 15.33 | 15.67 | 16.54 | 100.0% | 12.38 | 51.4% |
| 16 | Experience-first | none (0%) | 10000 | 100.0% | 6.50 | 7.63 | 10.04 | 10.54 | 13.04 | 100.0% | 7.58 | 65.1% |
| 16 | Experience-first | 10% | 10000 | 100.0% | 6.33 | 7.42 | 9.46 | 10.29 | 12.33 | 100.0% | 7.38 | 64.5% |
| 16 | Experience-first | 15% | 10000 | 100.0% | 6.25 | 7.29 | 9.33 | 10.13 | 12.25 | 100.0% | 7.25 | 64.8% |

### 5.2 Pulls, duplicates, Stardust, earned/spent and final balances

| Play h/day | Strategy | Offline | Pulls mean | Duplicates mean | Duplicate rate | Stardust earned / spent | Exchanges mean | Lifetime earned P50 | Final Dew balance P10 / P50 / P90 | Offline share of income | Savings / optional left mean |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | Collection-first | none (0%) | 323.1 | 248.3 | 76.8% | 545.9 / 487.1 | 2.14 | 184,702 | 352 / 1,763 / 3,699 | 0.0% | 0 / 0 |
| 2 | Collection-first | 10% | 321.9 | 247.0 | 76.7% | 543.1 / 484.6 | 2.14 | 187,418 | 735 / 3,982 / 10,728 | 52.4% | 0 / 0 |
| 2 | Collection-first | 15% | 322.5 | 247.6 | 76.8% | 544.0 / 486.4 | 2.14 | 189,705 | 943 / 5,881 / 14,738 | 62.4% | 0 / 0 |
| 2 | Balanced | none (0%) | 337.5 | 262.5 | 77.8% | 572.9 / 492.9 | 1.97 | 220,241 | 12,356 / 16,677 / 25,130 | 0.0% | 11,648 / 4,322 |
| 2 | Balanced | 10% | 337.7 | 262.6 | 77.8% | 573.1 / 491.7 | 1.97 | 224,091 | 13,521 / 19,966 / 28,740 | 52.4% | 11,816 / 4,411 |
| 2 | Balanced | 15% | 339.5 | 264.5 | 77.9% | 577.2 / 496.6 | 1.99 | 227,470 | 14,096 / 22,165 / 32,181 | 62.2% | 11,976 / 4,581 |
| 2 | Savings + creative | none (0%) | 323.3 | 248.5 | 76.8% | 546.2 / 487.9 | 2.15 | 283,522 | 61,243 / 72,562 / 92,437 | 0.0% | 72,961 / 452 |
| 2 | Savings + creative | 10% | 322.6 | 247.8 | 76.8% | 544.6 / 487.0 | 2.15 | 286,040 | 63,789 / 75,564 / 95,497 | 52.4% | 73,591 / 450 |
| 2 | Savings + creative | 15% | 322.8 | 247.9 | 76.8% | 544.9 / 486.5 | 2.14 | 288,159 | 64,952 / 77,314 / 96,723 | 62.2% | 74,087 / 455 |
| 2 | Experience-first | none (0%) | 337.5 | 262.5 | 77.8% | 573.6 / 492.9 | 1.97 | 287,720 | 15,488 / 20,551 / 36,271 | 0.0% | 15,199 / 6,927 |
| 2 | Experience-first | 10% | 337.8 | 262.8 | 77.8% | 573.5 / 492.8 | 1.97 | 290,827 | 16,595 / 23,534 / 39,025 | 52.4% | 15,382 / 6,939 |
| 2 | Experience-first | 15% | 338.1 | 263.1 | 77.8% | 574.4 / 493.0 | 1.97 | 294,019 | 17,135 / 25,336 / 39,962 | 62.3% | 15,487 / 6,849 |
| 4 | Collection-first | none (0%) | 323.1 | 248.3 | 76.8% | 545.9 / 487.1 | 2.14 | 184,702 | 352 / 1,763 / 3,699 | 0.0% | 0 / 0 |
| 4 | Collection-first | 10% | 322.0 | 247.2 | 76.8% | 543.1 / 485.3 | 2.15 | 186,202 | 552 / 2,765 / 9,156 | 33.4% | 0 / 0 |
| 4 | Collection-first | 15% | 322.8 | 248.0 | 76.8% | 545.0 / 488.6 | 2.17 | 188,217 | 587 / 3,318 / 12,807 | 43.1% | 0 / 0 |
| 4 | Balanced | none (0%) | 337.5 | 262.5 | 77.8% | 572.9 / 492.9 | 1.97 | 220,241 | 12,356 / 16,677 / 25,130 | 0.0% | 11,648 / 4,322 |
| 4 | Balanced | 10% | 337.0 | 262.0 | 77.7% | 571.8 / 490.8 | 1.96 | 222,783 | 12,927 / 18,636 / 27,222 | 33.3% | 11,729 / 4,378 |
| 4 | Balanced | 15% | 337.0 | 262.0 | 77.7% | 571.7 / 492.6 | 1.97 | 224,606 | 13,181 / 19,709 / 29,456 | 42.9% | 11,800 / 4,368 |
| 4 | Savings + creative | none (0%) | 323.3 | 248.5 | 76.8% | 546.2 / 487.9 | 2.15 | 283,522 | 61,243 / 72,562 / 92,437 | 0.0% | 72,961 / 452 |
| 4 | Savings + creative | 10% | 322.0 | 247.2 | 76.8% | 543.3 / 485.6 | 2.15 | 284,356 | 62,846 / 74,151 / 93,879 | 33.4% | 73,160 / 450 |
| 4 | Savings + creative | 15% | 322.6 | 247.7 | 76.8% | 544.1 / 485.5 | 2.15 | 286,250 | 63,621 / 75,440 / 95,410 | 43.0% | 73,587 / 451 |
| 4 | Experience-first | none (0%) | 337.5 | 262.5 | 77.8% | 573.6 / 492.9 | 1.97 | 287,720 | 15,488 / 20,551 / 36,271 | 0.0% | 15,199 / 6,927 |
| 4 | Experience-first | 10% | 337.0 | 262.0 | 77.7% | 571.8 / 490.4 | 1.96 | 289,744 | 16,166 / 22,568 / 37,268 | 33.4% | 15,278 / 6,843 |
| 4 | Experience-first | 15% | 337.8 | 262.8 | 77.8% | 574.0 / 492.6 | 1.97 | 291,118 | 16,349 / 23,639 / 39,023 | 42.9% | 15,382 / 6,835 |
| 8 | Collection-first | none (0%) | 323.1 | 248.3 | 76.8% | 545.9 / 487.1 | 2.14 | 184,702 | 352 / 1,763 / 3,699 | 0.0% | 0 / 0 |
| 8 | Collection-first | 10% | 322.6 | 247.7 | 76.8% | 544.4 / 485.8 | 2.16 | 185,394 | 426 / 2,155 / 6,128 | 16.7% | 0 / 0 |
| 8 | Collection-first | 15% | 322.7 | 247.9 | 76.8% | 544.9 / 486.0 | 2.14 | 185,898 | 478 / 2,395 / 8,732 | 23.2% | 0 / 0 |
| 8 | Balanced | none (0%) | 337.5 | 262.5 | 77.8% | 572.9 / 492.9 | 1.97 | 220,241 | 12,356 / 16,677 / 25,130 | 0.0% | 11,648 / 4,322 |
| 8 | Balanced | 10% | 337.9 | 262.9 | 77.8% | 573.7 / 493.0 | 1.97 | 221,218 | 12,616 / 17,535 / 25,985 | 16.7% | 11,706 / 4,369 |
| 8 | Balanced | 15% | 337.4 | 262.4 | 77.8% | 572.2 / 492.3 | 1.97 | 222,292 | 12,596 / 18,028 / 26,835 | 23.1% | 11,722 / 4,344 |
| 8 | Savings + creative | none (0%) | 323.3 | 248.5 | 76.8% | 546.2 / 487.9 | 2.15 | 283,522 | 61,243 / 72,562 / 92,437 | 0.0% | 72,961 / 452 |
| 8 | Savings + creative | 10% | 322.2 | 247.4 | 76.8% | 543.6 / 486.6 | 2.14 | 283,727 | 62,120 / 73,196 / 92,580 | 16.6% | 72,914 / 451 |
| 8 | Savings + creative | 15% | 321.7 | 246.9 | 76.7% | 543.1 / 485.6 | 2.15 | 283,799 | 62,418 / 73,670 / 93,304 | 23.1% | 72,973 / 447 |
| 8 | Experience-first | none (0%) | 337.5 | 262.5 | 77.8% | 573.6 / 492.9 | 1.97 | 287,720 | 15,488 / 20,551 / 36,271 | 0.0% | 15,199 / 6,927 |
| 8 | Experience-first | 10% | 338.0 | 263.0 | 77.8% | 574.2 / 492.6 | 1.97 | 288,864 | 15,751 / 21,595 / 36,991 | 16.7% | 15,267 / 6,900 |
| 8 | Experience-first | 15% | 337.3 | 262.3 | 77.8% | 572.7 / 492.8 | 1.97 | 288,894 | 15,801 / 22,024 / 37,351 | 23.1% | 15,266 / 6,821 |
| 16 | Collection-first | none (0%) | 323.1 | 248.3 | 76.8% | 545.9 / 487.1 | 2.14 | 184,702 | 352 / 1,763 / 3,699 | 0.0% | 0 / 0 |
| 16 | Collection-first | 10% | 322.2 | 247.4 | 76.8% | 543.6 / 485.2 | 2.14 | 184,537 | 379 / 1,879 / 4,046 | 4.7% | 0 / 0 |
| 16 | Collection-first | 15% | 322.4 | 247.5 | 76.8% | 543.6 / 485.4 | 2.15 | 184,581 | 374 / 1,927 / 4,207 | 6.8% | 0 / 0 |
| 16 | Balanced | none (0%) | 337.5 | 262.5 | 77.8% | 572.9 / 492.9 | 1.97 | 220,241 | 12,356 / 16,677 / 25,130 | 0.0% | 11,648 / 4,322 |
| 16 | Balanced | 10% | 337.0 | 261.9 | 77.7% | 571.3 / 492.1 | 1.97 | 220,165 | 12,383 / 16,694 / 25,262 | 4.7% | 11,637 / 4,272 |
| 16 | Balanced | 15% | 336.9 | 261.9 | 77.7% | 571.4 / 492.0 | 1.97 | 220,582 | 12,515 / 16,956 / 25,386 | 6.9% | 11,646 / 4,311 |
| 16 | Savings + creative | none (0%) | 323.3 | 248.5 | 76.8% | 546.2 / 487.9 | 2.15 | 283,522 | 61,243 / 72,562 / 92,437 | 0.0% | 72,961 / 452 |
| 16 | Savings + creative | 10% | 322.2 | 247.4 | 76.8% | 543.9 / 485.7 | 2.15 | 282,807 | 61,403 / 72,412 / 92,437 | 4.7% | 72,756 / 451 |
| 16 | Savings + creative | 15% | 322.2 | 247.3 | 76.8% | 543.5 / 486.0 | 2.14 | 282,818 | 61,379 / 72,560 / 92,591 | 7.0% | 72,764 / 448 |
| 16 | Experience-first | none (0%) | 337.5 | 262.5 | 77.8% | 573.6 / 492.9 | 1.97 | 287,720 | 15,488 / 20,551 / 36,271 | 0.0% | 15,199 / 6,927 |
| 16 | Experience-first | 10% | 337.8 | 262.7 | 77.8% | 573.4 / 493.5 | 1.98 | 288,003 | 15,606 / 20,842 / 36,705 | 4.7% | 15,222 / 6,996 |
| 16 | Experience-first | 15% | 337.6 | 262.6 | 77.8% | 573.4 / 493.7 | 1.98 | 288,127 | 15,554 / 20,922 / 36,842 | 7.0% | 15,223 / 6,965 |

## 6. Detailed evidence at reference cells

### 6.1 SYNTHETIC full base · 8 h/day · Collection-first · offline 15% (diligent reference)

Cell: synthetic-full-base-v1 · 8 h/day · Collection-first · offline 15% · N=10000 · configHash `ed1ea8bc8c140448b6172252b6e05962f403e06a24328f1c28a8ae68005ddd3d`

**Completion:** 10000/10000 reached the primary goal within 365 days (100.0%). P10/P50/P90/P95/P99 = 23.33 / 27.04 / 29.33 / 30.21 / 32.04 days; mean 26.75; min/max 15.29 / 35.08. By day 30: **90.3%**.

| Completion checkpoint | Share of all runs complete |
| --- | --- |
| Day 5 | 0.0% |
| Day 10 | 0.0% |
| Day 15 | 0.0% |
| Day 20 | 0.2% |
| Day 25 | 18.0% |
| Day 30 | 90.3% |
| Day 45 | 100.0% |
| Day 60 | 100.0% |
| Day 90 | 100.0% |
| Day 120 | 100.0% |
| Day 180 | 100.0% |
| Day 270 | 100.0% |
| Day 365 | 100.0% |

| Component first completed | Reached share | P10 d | P50 d | P90 d | Mean d |
| --- | --- | --- | --- | --- | --- |
| Direction-enumerated core (creatures+habitat+capacity for synthetic; excludes styles) | 100.0% | 17.33 | 21.04 | 22.21 | 20.33 |
| All creature variants | 100.0% | 11.08 | 14.13 | 15.33 | 13.73 |
| All habitat rewards / tiles | 100.0% | 17.33 | 21.04 | 22.21 | 20.33 |
| All styles | 100.0% | 23.33 | 27.04 | 29.33 | 26.75 |
| 36 placed tiles + 12 active creatures | 100.0% | 11.33 | 15.04 | 16.17 | 14.33 |

**Expansion / capacity milestones** (fractional day; reached share counts runs that got there before stopping):

| Milestone | Reached share | P50 d | P90 d | Mean d |
| --- | --- | --- | --- | --- |
| Expansion tier 1 purchased | 100.0% | 0.08 | 0.08 | 0.08 |
| Expansion tier 2 purchased | 100.0% | 0.25 | 0.25 | 0.24 |
| Expansion tier 3 purchased | 100.0% | 1.04 | 1.04 | 0.99 |
| 18 placed tiles | 100.0% | 14.29 | 16.04 | 14.04 |
| 27 placed tiles | 100.0% | 15.04 | 16.13 | 14.23 |
| 36 placed tiles | 100.0% | 15.04 | 16.17 | 14.33 |
| Usable active cap 3 | 100.0% | 0.08 | 0.08 | 0.08 |
| Usable active cap 6 | 100.0% | 14.29 | 16.04 | 14.04 |
| Usable active cap 9 | 100.0% | 15.04 | 16.13 | 14.23 |
| Usable active cap 12 | 100.0% | 15.04 | 16.17 | 14.33 |
| 12 active creatures producing | 100.0% | 15.04 | 16.17 | 14.33 |

Mean tiers purchased by day 30: 3.00; final mean 3.00. Expansion fee share of Dew spent: 0.39%.

**Pulls, new items and duplicates by machine** (means per run; rarity columns C / U / R / E / L):

| Machine | Pulls by rarity | Pulls total | New from pulls by rarity | Duplicates by rarity |
| --- | --- | --- | --- | --- |
| creature | 125.3 / 70.1 / 37.6 / 19.8 / 5.6 | 258.4 | 20.0 / 14.0 / 10.0 / 8.0 / 5.6 | 105.3 / 56.1 / 27.6 / 11.8 / 0.0 |
| habitat | 331.1 / 185.5 / 111.5 / 53.3 / 12.4 | 693.8 | 51.0 / 34.0 / 34.0 / 17.0 / 12.0 | 280.1 / 151.5 / 77.5 / 36.3 / 0.4 |
| style | 251.8 / 140.9 / 75.7 / 30.2 / 5.1 | 503.7 | 15.0 / 13.0 / 13.0 / 10.0 / 5.1 | 236.8 / 127.9 / 62.7 / 20.2 / 0.0 |

Total pulls mean 1455.9; total duplicates mean 1194.3 (P10/P50/P90 1023 / 1191 / 1370); duplicate rate 82.03% of pulls. Duplicate mix by rarity (mean count): C 622.2, U 335.5, R 167.8, E 68.4, L 0.4.

**Pity forced by elapsed counters (mean per run):** creature epic+ 4.58, creature legendary 2.96, habitat rare+ 10.18, habitat epic+ 12.07, habitat legendary 5.46; total 35.26. These count draws where the hard pity threshold supplied a tier higher than the natural roll, not every high-rarity hit.

**Stardust:** earned mean 2658.5, spent mean 2593.6, final balance P10/P50/P90 0.0 / 12.0 / 201.0. Exchanges total mean 10.38: by rarity C/U/R/E/L 0.00 / 0.00 / 0.00 / 0.00 / 10.37; by machine creature/habitat/style 1.44 / 5.00 / 3.94.

**Dew spending mix and final balances** (means per run at completion/censor; final balance = unspent wallet + savings + optional fund):

| Sink | Mean Dew spent | Share of total spent |
| --- | --- | --- |
| Creature pulls | 155,011 | 20.63% |
| Habitat pulls | 291,404 | 38.77% |
| Style pulls | 302,243 | 40.22% |
| Expansion tiers | 2,900 | 0.39% |
| Creative duplicates | 0 | 0.00% |
| Experiences / festivals | 0 | 0.00% |

Lifetime Dew earned P10/P50/P90 659,187 / 752,856 / 854,772 (mean 755,638); final Dew balance P10/P50/P90/P95/P99 601 / 2,939 / 10,637 / 12,901 / 14,916 (mean 4,079). Final balance composition means: spendable wallet 4,079, savings kept 0, optional fund left 0.

**Offline and lucky events:** offline earned mean 174,352 Dew; offline share of total lifetime income P10/P50/P90 22.5% / 23.1% / 23.6% (aggregate ratio 23.07%). Lucky windfalls mean 6.47 events and 17,384 Dew (2.30% of lifetime income).

**Optional purchases:** none by strategy (0 Dew on creative duplicates or experiences).

**Final state means:** tiers purchased 3.00/3, placed active tiles 36.00, usable active cap 12.00, active creatures producing 12.00, creatures owned 60.00, habitat items owned 162.00, styles owned 60.00.

**Day-30 snapshot for the 967 runs still collecting at the end of day 30** (runs that finished earlier are represented by their completion-time final balances above; no post-completion income is invented): means — lifetime earned 846,244, offline earned 199,466, wallet 11,178, savings 0, optional fund 0, Dew balance 11,178, Stardust balance 140, spent total 835,066, tiers purchased 3.00, active tiles 36.0, active cap 12.0, active creatures 12.0, owned creatures 60.0, habitat items 162.0, styles 58.3, pulls creature/habitat/style 285.8 / 719.3 / 597.6, duplicates 1343.9, exchanges 11.41. Median Dew balance 11,182; median Stardust balance 150.

### 6.2 SYNTHETIC full base · 8 h/day · Balanced · offline 15%

Cell: synthetic-full-base-v1 · 8 h/day · Balanced · offline 15% · N=10000 · configHash `b68e57a4198c37cb6c8c1f3b29fa32e6ffe513ddfbd7921742fa568fae17c476`

**Completion:** 10000/10000 reached the primary goal within 365 days (100.0%). P10/P50/P90/P95/P99 = 21.04 / 24.21 / 28.04 / 29.04 / 30.25 days; mean 24.36; min/max 15.33 / 33.33. By day 30: **97.7%**.

| Completion checkpoint | Share of all runs complete |
| --- | --- |
| Day 5 | 0.0% |
| Day 10 | 0.0% |
| Day 15 | 0.0% |
| Day 20 | 4.0% |
| Day 25 | 54.4% |
| Day 30 | 97.7% |
| Day 45 | 100.0% |
| Day 60 | 100.0% |
| Day 90 | 100.0% |
| Day 120 | 100.0% |
| Day 180 | 100.0% |
| Day 270 | 100.0% |
| Day 365 | 100.0% |

| Component first completed | Reached share | P10 d | P50 d | P90 d | Mean d |
| --- | --- | --- | --- | --- | --- |
| Direction-enumerated core (creatures+habitat+capacity for synthetic; excludes styles) | 100.0% | 20.12 | 22.21 | 24.25 | 22.29 |
| All creature variants | 100.0% | 9.29 | 10.33 | 12.04 | 10.61 |
| All habitat rewards / tiles | 100.0% | 20.12 | 22.21 | 24.25 | 22.29 |
| All styles | 100.0% | 20.04 | 24.21 | 28.04 | 24.02 |
| 36 placed tiles + 12 active creatures | 100.0% | 4.04 | 4.04 | 4.08 | 3.99 |

**Expansion / capacity milestones** (fractional day; reached share counts runs that got there before stopping):

| Milestone | Reached share | P50 d | P90 d | Mean d |
| --- | --- | --- | --- | --- |
| Expansion tier 1 purchased | 100.0% | 0.13 | 0.13 | 0.12 |
| Expansion tier 2 purchased | 100.0% | 1.04 | 1.04 | 0.84 |
| Expansion tier 3 purchased | 100.0% | 1.04 | 2.04 | 1.36 |
| 18 placed tiles | 100.0% | 2.25 | 2.29 | 2.24 |
| 27 placed tiles | 100.0% | 3.21 | 3.25 | 3.19 |
| 36 placed tiles | 100.0% | 4.04 | 4.08 | 3.99 |
| Usable active cap 3 | 100.0% | 0.13 | 0.13 | 0.12 |
| Usable active cap 6 | 100.0% | 2.25 | 2.29 | 2.24 |
| Usable active cap 9 | 100.0% | 3.21 | 3.25 | 3.19 |
| Usable active cap 12 | 100.0% | 4.04 | 4.08 | 3.99 |
| 12 active creatures producing | 100.0% | 4.04 | 4.08 | 3.99 |

Mean tiers purchased by day 30: 3.00; final mean 3.00. Expansion fee share of Dew spent: 0.31%.

**Pulls, new items and duplicates by machine** (means per run; rarity columns C / U / R / E / L):

| Machine | Pulls by rarity | Pulls total | New from pulls by rarity | Duplicates by rarity |
| --- | --- | --- | --- | --- |
| creature | 89.8 / 50.3 / 26.9 / 14.2 / 3.9 | 185.1 | 20.0 / 14.0 / 10.0 / 8.0 / 3.9 | 69.8 / 36.3 / 16.9 / 6.2 / 0.0 |
| habitat | 317.0 / 177.5 / 106.7 / 50.9 / 10.2 | 662.2 | 51.0 / 34.0 / 34.0 / 17.0 / 9.7 | 266.0 / 143.5 / 72.7 / 33.9 / 0.5 |
| style | 383.6 / 214.9 / 115.2 / 46.0 / 7.7 | 767.3 | 15.0 / 13.0 / 13.0 / 10.0 / 7.7 | 368.6 / 201.9 / 102.2 / 36.0 / 0.0 |

Total pulls mean 1614.6; total duplicates mean 1354.4 (P10/P50/P90 1117 / 1351 / 1595); duplicate rate 83.88% of pulls. Duplicate mix by rarity (mean count): C 704.4, U 381.7, R 191.8, E 76.0, L 0.5.

**Pity forced by elapsed counters (mean per run):** creature epic+ 3.24, creature legendary 2.00, habitat rare+ 9.72, habitat epic+ 11.42, habitat legendary 3.58; total 29.96. These count draws where the hard pity threshold supplied a tier higher than the natural roll, not every high-rarity hit.

**Stardust:** earned mean 3008.8, spent mean 2935.5, final balance P10/P50/P90 0.0 / 29.0 / 209.0. Exchanges total mean 11.79: by rarity C/U/R/E/L 0.01 / 0.01 / 0.02 / 0.01 / 11.73; by machine creature/habitat/style 3.13 / 7.37 / 1.28.

**Dew spending mix and final balances** (means per run at completion/censor; final balance = unspent wallet + savings + optional fund):

| Sink | Mean Dew spent | Share of total spent |
| --- | --- | --- |
| Creature pulls | 111,058 | 11.72% |
| Habitat pulls | 278,143 | 29.35% |
| Style pulls | 460,382 | 48.59% |
| Expansion tiers | 2,900 | 0.31% |
| Creative duplicates | 4,069 | 0.43% |
| Experiences / festivals | 91,029 | 9.61% |

Lifetime Dew earned P10/P50/P90 844,310 / 1,006,166 / 1,169,806 (mean 1,006,995); final Dew balance P10/P50/P90/P95/P99 48,009 / 58,804 / 71,213 / 75,271 / 81,295 (mean 59,415). Final balance composition means: spendable wallet 3,463, savings kept 50,350, optional fund left 5,602.

**Offline and lucky events:** offline earned mean 232,457 Dew; offline share of total lifetime income P10/P50/P90 22.6% / 23.1% / 23.5% (aggregate ratio 23.08%). Lucky windfalls mean 5.94 events and 23,288 Dew (2.31% of lifetime income).

**Optional purchases (mean counts per run):** creative_300 ×1.97, creative_600 ×1.96, creative_1200 ×1.92, experience_picnic ×1.96, experience_garden_party ×1.93, experience_birthday ×1.84, experience_blossom ×1.64, experience_lantern ×1.27, experience_stargazing ×1.04, experience_grand_festival ×0.97. Optional spend means: creative 4,069, experiences 91,029.

**Final state means:** tiers purchased 3.00/3, placed active tiles 36.00, usable active cap 12.00, active creatures producing 12.00, creatures owned 60.00, habitat items owned 162.00, styles owned 60.00.

**Day-30 snapshot for the 228 runs still collecting at the end of day 30** (runs that finished earlier are represented by their completion-time final balances above; no post-completion income is invented): means — lifetime earned 1,260,312, offline earned 295,218, wallet 9,540, savings 63,016, optional fund 2,963, Dew balance 75,518, Stardust balance 145, spent total 1,184,794, tiers purchased 3.00, active tiles 36.0, active cap 12.0, active creatures 12.0, owned creatures 60.0, habitat items 162.0, styles 58.5, pulls creature/habitat/style 192.6 / 715.6 / 1071.1, duplicates 1723.8, exchanges 14.83. Median Dew balance 75,465; median Stardust balance 153.

### 6.3 ACTUAL catalog snapshot · 8 h/day · Collection-first · offline 15%

Cell: actual-catalog-snapshot-2026-12-16 · 8 h/day · Collection-first · offline 15% · N=10000 · configHash `5980721755788610d9ef6532b286e220241b0ccd5926f767552ef39fc6ca4434`

**Completion:** 10000/10000 reached the primary goal within 365 days (100.0%). P10/P50/P90/P95/P99 = 11.25 / 14.04 / 16.29 / 17.08 / 18.04 days; mean 13.98; min/max 6.04 / 20.04. By day 30: **100.0%**.

| Completion checkpoint | Share of all runs complete |
| --- | --- |
| Day 5 | 0.0% |
| Day 10 | 0.9% |
| Day 15 | 60.7% |
| Day 20 | 100.0% |
| Day 25 | 100.0% |
| Day 30 | 100.0% |
| Day 45 | 100.0% |
| Day 60 | 100.0% |
| Day 90 | 100.0% |
| Day 120 | 100.0% |
| Day 180 | 100.0% |
| Day 270 | 100.0% |
| Day 365 | 100.0% |

| Component first completed | Reached share | P10 d | P50 d | P90 d | Mean d |
| --- | --- | --- | --- | --- | --- |
| Direction-enumerated core (creatures+habitat+capacity for synthetic; excludes styles) | 100.0% | 10.33 | 13.25 | 15.21 | 13.13 |
| All creature variants | 100.0% | 9.29 | 12.21 | 14.21 | 12.10 |
| All habitat rewards / tiles | 100.0% | 10.33 | 13.25 | 15.21 | 13.13 |
| All styles | 100.0% | 11.25 | 14.04 | 16.29 | 13.98 |
| 36 placed tiles + 12 active creatures | 51.7% | 10.29 | 13.04 | 15.21 | 12.88 |

**Expansion / capacity milestones** (fractional day; reached share counts runs that got there before stopping):

| Milestone | Reached share | P50 d | P90 d | Mean d |
| --- | --- | --- | --- | --- |
| Expansion tier 1 purchased | 100.0% | 0.08 | 0.08 | 0.08 |
| Expansion tier 2 purchased | 100.0% | 0.25 | 0.25 | 0.24 |
| Expansion tier 3 purchased | 100.0% | 1.04 | 1.04 | 0.99 |
| 18 placed tiles | 100.0% | 13.04 | 15.04 | 12.63 |
| 27 placed tiles | 100.0% | 12.25 | 15.13 | 10.37 |
| 36 placed tiles | 100.0% | 10.04 | 14.33 | 6.17 |
| Usable active cap 3 | 100.0% | 0.08 | 0.08 | 0.08 |
| Usable active cap 6 | 100.0% | 13.04 | 15.04 | 12.63 |
| Usable active cap 9 | 100.0% | 12.25 | 15.13 | 10.37 |
| Usable active cap 12 | 100.0% | 10.04 | 14.33 | 6.17 |
| 12 active creatures producing | 100.0% | 10.04 | 14.33 | 6.17 |

Mean tiers purchased by day 30: 3.00; final mean 3.00. Expansion fee share of Dew spent: 1.54%.

**Pulls, new items and duplicates by machine** (means per run; rarity columns C / U / R / E / L):

| Machine | Pulls by rarity | Pulls total | New from pulls by rarity | Duplicates by rarity |
| --- | --- | --- | --- | --- |
| creature | 109.2 / 61.1 / 32.8 / 17.3 / 4.9 | 225.3 | 17.0 / 12.0 / 9.0 / 7.0 / 4.9 | 92.2 / 49.1 / 23.8 / 10.3 / 0.0 |
| habitat | 22.4 / 12.6 / 7.5 / 3.6 / 0.8 | 46.9 | 7.0 / 4.0 / 4.0 / 2.0 / 0.8 | 15.4 / 8.6 / 3.5 / 1.6 / 0.1 |
| style | 25.2 / 14.1 / 7.6 / 3.0 / 0.5 | 50.5 | 2.0 / 2.0 / 1.9 / 0.9 / 0.5 | 23.2 / 12.2 / 5.7 / 2.1 / 0.0 |

Total pulls mean 322.7; total duplicates mean 247.9 (P10/P50/P90 193 / 238 / 326); duplicate rate 76.80% of pulls. Duplicate mix by rarity (mean count): C 130.9, U 69.9, R 33.0, E 14.0, L 0.1.

**Pity forced by elapsed counters (mean per run):** creature epic+ 3.99, creature legendary 2.60, habitat rare+ 0.70, habitat epic+ 0.84, habitat legendary 0.37; total 8.49. These count draws where the hard pity threshold supplied a tier higher than the natural roll, not every high-rarity hit.

**Stardust:** earned mean 544.9, spent mean 486.0, final balance P10/P50/P90 0.0 / 9.0 / 196.0. Exchanges total mean 2.14: by rarity C/U/R/E/L 0.02 / 0.04 / 0.11 / 0.09 / 1.89; by machine creature/habitat/style 1.14 / 0.22 / 0.78.

**Dew spending mix and final balances** (means per run at completion/censor; final balance = unspent wallet + savings + optional fund):

| Sink | Mean Dew spent | Share of total spent |
| --- | --- | --- |
| Creature pulls | 135,191 | 71.88% |
| Habitat pulls | 19,704 | 10.48% |
| Style pulls | 30,292 | 16.11% |
| Expansion tiers | 2,900 | 1.54% |
| Creative duplicates | 0 | 0.00% |
| Experiences / festivals | 0 | 0.00% |

Lifetime Dew earned P10/P50/P90 158,301 / 185,898 / 238,328 (mean 191,577); final Dew balance P10/P50/P90/P95/P99 478 / 2,395 / 8,732 / 11,309 / 14,521 (mean 3,491). Final balance composition means: spendable wallet 3,491, savings kept 0, optional fund left 0.

**Offline and lucky events:** offline earned mean 44,144 Dew; offline share of total lifetime income P10/P50/P90 21.2% / 23.2% / 24.6% (aggregate ratio 23.04%). Lucky windfalls mean 3.44 events and 4,468 Dew (2.33% of lifetime income).

**Optional purchases:** none by strategy (0 Dew on creative duplicates or experiences).

**Final state means:** tiers purchased 3.00/3, placed active tiles 32.16, usable active cap 10.01, active creatures producing 10.01, creatures owned 52.00, habitat items owned 18.00, styles owned 8.00.

**Day-30 snapshot:** every run in this cell had already completed on or before day 30, so there is no still-collecting day-30 state; completion-time final balances above are the recorded balances.

## 7. Sensitivity analysis — one-factor arms at the diligent reference

365-day horizon; synthetic full base, 8 h/day, collection-first, offline 15%, 10,000 paired seeds per arm. Each arm is a separately validated and hashed effective configuration.

| Sensitivity arm | N | Completed | P10 d | P50 d | ΔP50 vs baseline | P90 d | P95 d | P99 d | By day 30 | Core P50 d | Duplicates mean | Final Dew P50 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Candidate as configured (reference) | 10,000 | 100.0% | 23.33 | 27.04 | +0.00 d | 29.33 | 30.21 | 32.04 | 90.3% | 21.04 | 1194.3 | 2,939 |
| Creature Egg price 650 (approved 650 alternative to evaluate) | 10,000 | 100.0% | 24.33 | 28.13 | +1.08 d | 31.04 | 32.04 | 33.13 | 75.9% | 22.04 | 1195.0 | 2,921 |
| Offline capped at 8 h (legacy anchor, modeling alternative) | 10,000 | 100.0% | 26.33 | 30.21 | +3.17 d | 33.21 | 34.17 | 36.04 | 40.1% | 23.21 | 1195.4 | 2,609 |
| Expansion fees zero (costScale 0) | 10,000 | 100.0% | 23.21 | 26.29 | -0.75 d | 29.17 | 30.08 | 31.25 | 92.7% | 20.21 | 1195.5 | 2,997 |
| Expansion fees ×4 (1400 / 3200 / 6400) | 10,000 | 100.0% | 35.33 | 87.25 | +60.21 d | 182.04 | 193.25 | 212.21 | 2.2% | 81.04 | 1195.9 | 2,680 |
| Expansion fees ×16 (5600 / 12800 / 25600) | 10,000 | 100.0% | 164.33 | 188.21 | +161.17 d | 214.17 | 221.25 | 236.04 | 0.0% | 188.21 | 1197.3 | 1,421 |
| Stardust exchange disabled (duplicates still return Stardust) | 10,000 | 100.0% | 30.04 | 35.25 | +8.21 d | 42.04 | 44.04 | 48.04 | 9.3% | 24.21 | 1745.3 | 3,000 |
| Lucky events deterministic (same expected 100% hourly total, no 3% windfall variance) | 10,000 | 100.0% | 23.33 | 27.04 | +0.00 d | 29.33 | 30.25 | 32.04 | 90.4% | 21.04 | 1197.1 | 2,962 |

Arms are also identifiable in [summary.json](summary.json) under `sensitivities[].arm` with `id`, `label`, `override` and `overrideHash`; the full effective candidate is hashed into each cell `meta.configHash`. Offline 0%/10% and all playtime/strategy variants are already in the main matrix.

## 8. Reproduction, integrity and limits

- Rerun from repository root: `node tools/simulation/run-r03.ts` (Node 26 native TypeScript, no new dependencies). Tests: `npx vitest run tests/r03Simulation.test.ts`. Typecheck: `npx tsc --noEmit -p tsconfig.json`.

- **Invariants checked during the run:** zero Dew conservation failures and zero Stardust conservation failures across all 104 cells × 10,000 runs; every summary reports reached counts explicitly, and censored runs are never counted as completions.

- **Environment:** Node v26.13.1, win32 10.0.26300 x64; total wall time 137.74 s. Generated files are under reports/production/r03-simulation/ only; candidate configs live under tools/simulation/configs/ and are never imported by src/, electron/ or the live content loader.

- **Honest limits:** this is a model, not a running game. Expansion plan/slot rules, pity boundary semantics, offline cap, first-new behavior beyond missing-in-tier selection, lucky-event variance, creative prices, optional-fund behavior and the synthetic wardrobe count are assumptions listed above and should not be quoted as approved values. The actual snapshot currently exposes provisional rewards under legacy status rules; those are reported as present content, not approved sale items (BL-0015). Real-money purchases, tickets without an approved grant schedule, and festival rewards beyond spending trial prices are not modeled. Monte Carlo is reproducible seeded pseudorandom evidence, not proof about a future live build.

