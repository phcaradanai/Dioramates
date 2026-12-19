# R03 / BL-0014 — Generous Economy reproducible seeded simulation

Generated 2026-12-16T16:56:21.367Z by `node tools/simulation/run-r03.ts` (Node v26.13.1). Runtime 141.8 s. **Evidence candidate only: the live economy was not modified and none of these numbers is production-locked.**

## 1. What was executed

- **Main matrix:** 96 evaluated configurations = 2 fixtures × {2, 4, 8, 16} play-hours/day × {collection-first, balanced, savings-creative, experience-first} × offline {none, 10%, 15%}. Each cell ran **10,000 independent seeds** (1..10000), horizon 365 simulated days. All 48 cells on the **SYNTHETIC full-base fixture** satisfy the ≥10,000-seed requirement; the same 48 cells were also run on the actual catalog snapshot derived from content/.
- **Sensitivity arms:** 8 separately hashed configurations at the diligent reference cell (synthetic full base, 8 h/day, collection-first, offline 15%), each on the same 10,000 seeds.
- **Candidate:** `tools/simulation/configs/generous-direction.candidate-r03-v1.json` — r03-candidate-v1.0.0, status `direction-candidate-not-live`, canonical SHA-256 `3afc481ef9c75f3a2e830148fb688d0f2fbdc02695ad6ef68817b9e813a72e48`, file SHA-256 `35152a26406ca729d42f4e889b36b08be4bc743f53242b51cd882b33a46586dc`.
- **Strategies:** `tools/simulation/configs/play-strategies.candidate-r03-v1.json` — r03-strategies-v1.0.0, `simulation-policy-assumptions-not-game-rules`, SHA-256 `686612be1af155d16c83ade02d5e0680ecafceab6478056cc8aac0bb91efeb33`.
- **Matrix:** `tools/simulation/configs/r03-matrix.v1.json` — r03-matrix-v1.0.0, file SHA-256 `6402f8cc94a2c668692d9af5093d7f633b643de44c2d8a95ddc6d17c459a1607`.
- **Deterministic results digest:** `9192757870df608f552fdff6cfe587cf4a153e11886849007a1f3f87e6eb49c0` (SHA-256 of canonical result summaries with wall-clock timing removed). JSON evidence: [summary.json](summary.json). Exact rerun command from the repository root: `node tools/simulation/run-r03.ts`.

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
- **Expansion (unapproved price mapping):** MODELING ASSUMPTION — the approved plan gives no new expansion fees or final plot/slot price table. The three tier fees reuse the live provisional capacity prices [350, 800, 1600] only as the most concrete shipped anchors, mapped onto plot packages + purchased active slots. They are NOT approved candidate values. costScale sensitivity (0, 4, 16) tests fee uncertainty. A strategy buys the next sequential tier as soon as its spendable Dew wallet covers cost × costScale, before considering gacha pulls in that hour. Expansion is never bought from ring-fenced savings/optional funds. MODEL ASSUMPTION: the player already owns 9 placed starter tiles. Every habitat draw or Stardust exchange that resolves to a tile reward gives one placeable copy and is placed immediately while a purchased tile slot is free; decorative object rewards do not occupy a tile. Completed plots = floor(active placed tiles / 9). The ceiling of supported active creatures is 3 × completed plots; usable active creature slots = min(purchased active slots, ceiling). Starting state: 9 placed tiles, 1 purchased/usable slot, starter creature active. 36 active tiles requires the third package and 36 total tile copies. This is a simplified growth model, not the R05 implementation contract.
- **Optional spending:** Optional sinks: experience prices below are the approved plan's TRIAL EXAMPLES (not locked); creative-duplicate ladder prices are simulation-only illustrations. Ring-fence shares live in the strategies config and are player-archetype assumptions, not game rules. Menus cycle in fixed order; an optional fund buys its next item whenever it can afford it. Ring-fence shares: Collection-first optional 0% + savings 0% (creature-first); Balanced optional 10% + savings 5% (interleaved); Savings + creative optional 10% + savings 25% (creature-first); Experience-first optional 30% + savings 5% (interleaved). Savings are deliberately never spent by those archetypes and remain in final balances.
- **Gacha outcome semantics:** one rarity roll per paid pull using the weights above; natural high rarity results reset lower pity counters. At a hard threshold the qualifying minimum tier is granted unless the natural roll is already higher; all lower applicable counters reset. Creature pity counts misses of epic+ / legendary; habitat counters reset when the simulated player moves to another selected theme. These boundary semantics are contract proposals for BL-0016, not approved implementation details.

## 4. Main results — SYNTHETIC full-base fixture (primary ≥10k-seed matrix)

**Primary goal** = all 60 variants + all 162 unique tiles + the synthetic 60-style wardrobe + 36 placed active tiles + 12 active creatures. Completion day is fractional (day 1 begins at 0; an end-of-hour purchase at hour h on day d is day d−1+h/24). Percentiles cover completed runs; every cell reached 100% unless a Completed value below says otherwise.

### 4.1 Completion distributions

| Play h/day | Strategy | Offline | N | Completed | P10 d | P50 d | P90 d | P95 d | P99 d | By day 30 | Core P50 d |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | Collection-first | none (0%) | 10000 | 100.0% | 124.04 | 141.04 | 155.04 | 159.04 | 166.08 | 0.0% | 108.08 |
| 2 | Collection-first | 10% | 10000 | 100.0% | 60.04 | 68.04 | 74.08 | 76.04 | 80.04 | 0.0% | 52.04 |
| 2 | Collection-first | 15% | 10000 | 100.0% | 47.04 | 54.04 | 59.04 | 60.08 | 63.04 | 0.0% | 41.08 |
| 2 | Balanced | none (0%) | 10000 | 100.0% | 108.04 | 126.08 | 143.18 | 148.08 | 158.08 | 0.0% | 115.08 |
| 2 | Balanced | 10% | 10000 | 100.0% | 53.04 | 62.04 | 70.04 | 73.04 | 77.04 | 0.0% | 57.04 |
| 2 | Balanced | 15% | 10000 | 100.0% | 42.04 | 49.04 | 56.04 | 58.04 | 61.04 | 0.0% | 45.04 |
| 2 | Savings + creative | none (0%) | 10000 | 100.0% | 189.08 | 215.08 | 237.08 | 243.04 | 253.08 | 0.0% | 166.04 |
| 2 | Savings + creative | 10% | 10000 | 100.0% | 91.04 | 103.04 | 113.05 | 116.04 | 121.04 | 0.0% | 79.08 |
| 2 | Savings + creative | 15% | 10000 | 100.0% | 73.04 | 82.08 | 91.04 | 93.04 | 97.04 | 0.0% | 64.04 |
| 2 | Experience-first | none (0%) | 10000 | 100.0% | 141.04 | 165.04 | 188.04 | 195.04 | 208.08 | 0.0% | 151.04 |
| 2 | Experience-first | 10% | 10000 | 100.0% | 68.04 | 79.08 | 90.08 | 93.08 | 100.04 | 0.0% | 73.04 |
| 2 | Experience-first | 15% | 10000 | 100.0% | 55.04 | 64.04 | 73.04 | 75.08 | 80.04 | 0.0% | 59.04 |
| 4 | Collection-first | none (0%) | 10000 | 100.0% | 62.04 | 70.13 | 77.13 | 79.13 | 83.08 | 0.0% | 54.08 |
| 4 | Collection-first | 10% | 10000 | 100.0% | 41.13 | 47.04 | 52.04 | 53.04 | 55.13 | 0.0% | 36.13 |
| 4 | Collection-first | 15% | 10000 | 100.0% | 35.17 | 40.17 | 44.17 | 46.04 | 48.04 | 0.1% | 31.13 |
| 4 | Balanced | none (0%) | 10000 | 100.0% | 54.04 | 63.08 | 71.25 | 74.08 | 79.08 | 0.0% | 57.17 |
| 4 | Balanced | 10% | 10000 | 100.0% | 36.13 | 42.13 | 48.08 | 50.04 | 53.04 | 0.3% | 39.04 |
| 4 | Balanced | 15% | 10000 | 100.0% | 31.08 | 36.17 | 41.17 | 43.04 | 46.04 | 4.6% | 33.17 |
| 4 | Savings + creative | none (0%) | 10000 | 100.0% | 94.17 | 107.17 | 118.17 | 121.13 | 126.17 | 0.0% | 83.04 |
| 4 | Savings + creative | 10% | 10000 | 100.0% | 64.04 | 72.13 | 80.04 | 82.04 | 85.08 | 0.0% | 56.04 |
| 4 | Savings + creative | 15% | 10000 | 100.0% | 55.04 | 62.08 | 68.17 | 70.04 | 73.04 | 0.0% | 48.04 |
| 4 | Experience-first | none (0%) | 10000 | 100.0% | 70.13 | 82.13 | 94.04 | 97.13 | 104.08 | 0.0% | 75.13 |
| 4 | Experience-first | 10% | 10000 | 100.0% | 48.04 | 56.04 | 63.17 | 65.17 | 70.04 | 0.0% | 51.04 |
| 4 | Experience-first | 15% | 10000 | 100.0% | 41.08 | 48.04 | 54.13 | 56.17 | 60.04 | 0.0% | 44.04 |
| 8 | Collection-first | none (0%) | 10000 | 100.0% | 31.04 | 35.13 | 38.29 | 39.29 | 41.25 | 5.6% | 27.08 |
| 8 | Collection-first | 10% | 10000 | 100.0% | 26.04 | 29.21 | 32.17 | 33.08 | 34.29 | 56.2% | 22.29 |
| 8 | Collection-first | 15% | 10000 | 100.0% | 24.04 | 27.13 | 30.04 | 30.33 | 32.04 | 88.4% | 21.04 |
| 8 | Balanced | none (0%) | 10000 | 100.0% | 27.04 | 31.25 | 35.40 | 37.08 | 39.25 | 32.0% | 28.33 |
| 8 | Balanced | 10% | 10000 | 100.0% | 22.33 | 26.21 | 30.04 | 31.08 | 33.17 | 88.4% | 24.13 |
| 8 | Balanced | 15% | 10000 | 100.0% | 21.04 | 24.25 | 28.04 | 29.04 | 30.33 | 97.8% | 22.21 |
| 8 | Savings + creative | none (0%) | 10000 | 100.0% | 47.17 | 53.33 | 59.17 | 60.29 | 63.17 | 0.0% | 41.21 |
| 8 | Savings + creative | 10% | 10000 | 100.0% | 39.25 | 45.04 | 49.29 | 51.04 | 53.04 | 0.0% | 34.29 |
| 8 | Savings + creative | 15% | 10000 | 100.0% | 36.25 | 41.29 | 46.04 | 47.04 | 49.04 | 0.1% | 32.04 |
| 8 | Experience-first | none (0%) | 10000 | 100.0% | 35.13 | 41.13 | 47.04 | 48.29 | 52.08 | 0.5% | 37.29 |
| 8 | Experience-first | 10% | 10000 | 100.0% | 29.29 | 34.25 | 39.13 | 40.29 | 43.17 | 10.9% | 31.29 |
| 8 | Experience-first | 15% | 10000 | 100.0% | 27.21 | 32.04 | 36.21 | 37.29 | 40.04 | 26.1% | 29.13 |
| 16 | Collection-first | none (0%) | 10000 | 100.0% | 15.38 | 17.46 | 19.29 | 19.63 | 20.58 | 100.0% | 13.42 |
| 16 | Collection-first | 10% | 10000 | 100.0% | 14.58 | 16.58 | 18.42 | 19.04 | 19.58 | 100.0% | 12.67 |
| 16 | Collection-first | 15% | 10000 | 100.0% | 14.33 | 16.29 | 18.08 | 18.38 | 19.25 | 100.0% | 12.50 |
| 16 | Balanced | none (0%) | 10000 | 100.0% | 13.38 | 15.58 | 17.70 | 18.42 | 19.58 | 100.0% | 14.33 |
| 16 | Balanced | 10% | 10000 | 100.0% | 12.67 | 15.08 | 17.13 | 17.54 | 18.63 | 100.0% | 13.58 |
| 16 | Balanced | 15% | 10000 | 100.0% | 12.50 | 14.54 | 16.58 | 17.29 | 18.42 | 100.0% | 13.38 |
| 16 | Savings + creative | none (0%) | 10000 | 100.0% | 23.50 | 26.67 | 29.50 | 30.29 | 31.50 | 92.5% | 20.54 |
| 16 | Savings + creative | 10% | 10000 | 100.0% | 22.42 | 25.50 | 28.17 | 28.67 | 30.17 | 98.6% | 19.54 |
| 16 | Savings + creative | 15% | 10000 | 100.0% | 22.08 | 25.08 | 27.42 | 28.21 | 29.42 | 99.4% | 19.25 |
| 16 | Experience-first | none (0%) | 10000 | 100.0% | 17.46 | 20.46 | 23.38 | 24.29 | 26.08 | 100.0% | 18.63 |
| 16 | Experience-first | 10% | 10000 | 100.0% | 16.63 | 19.50 | 22.29 | 23.13 | 24.54 | 100.0% | 18.04 |
| 16 | Experience-first | 15% | 10000 | 100.0% | 16.42 | 19.25 | 22.04 | 22.54 | 24.08 | 100.0% | 17.50 |

### 4.2 Pulls, duplicates, Stardust, earned/spent and final balances

| Play h/day | Strategy | Offline | Pulls mean | Duplicates mean | Duplicate rate | Stardust earned / spent | Exchanges mean | Lifetime earned P50 | Final Dew balance P10 / P50 / P90 | Offline share of income | Savings / optional left mean |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | Collection-first | none (0%) | 1456.7 | 1195.1 | 82.0% | 2660.4 / 2594.9 | 10.38 | 752,297 | 454 / 2,268 / 4,060 | 0.0% | 0 / 0 |
| 2 | Collection-first | 10% | 1457.2 | 1195.6 | 82.0% | 2661.4 / 2593.9 | 10.38 | 756,191 | 980 / 5,269 / 12,616 | 52.4% | 0 / 0 |
| 2 | Collection-first | 15% | 1456.8 | 1195.1 | 82.0% | 2660.5 / 2593.8 | 10.38 | 758,370 | 1,229 / 7,659 / 17,117 | 62.3% | 0 / 0 |
| 2 | Balanced | none (0%) | 1616.8 | 1356.6 | 83.9% | 3014.8 / 2941.7 | 11.80 | 1,008,773 | 46,826 / 57,623 / 68,562 | 0.0% | 50,341 / 5,623 |
| 2 | Balanced | 10% | 1614.9 | 1354.6 | 83.9% | 3008.6 / 2936.5 | 11.78 | 1,009,726 | 49,625 / 60,960 / 73,199 | 52.4% | 50,451 / 5,611 |
| 2 | Balanced | 15% | 1615.5 | 1355.3 | 83.9% | 3010.8 / 2938.1 | 11.79 | 1,013,710 | 50,753 / 63,246 / 76,335 | 62.3% | 50,590 / 5,704 |
| 2 | Savings + creative | none (0%) | 1457.3 | 1195.7 | 82.0% | 2661.9 / 2594.8 | 10.38 | 1,156,418 | 254,348 / 291,120 / 330,965 | 0.0% | 289,832 / 457 |
| 2 | Savings + creative | 10% | 1456.5 | 1194.9 | 82.0% | 2659.6 / 2593.1 | 10.37 | 1,159,641 | 257,949 / 294,608 / 333,164 | 52.4% | 290,668 / 451 |
| 2 | Savings + creative | 15% | 1457.2 | 1195.6 | 82.0% | 2661.2 / 2594.7 | 10.38 | 1,162,999 | 259,426 / 296,325 / 336,025 | 62.3% | 291,374 / 450 |
| 2 | Experience-first | none (0%) | 1615.7 | 1355.5 | 83.9% | 3012.7 / 2939.4 | 11.79 | 1,317,844 | 62,657 / 75,674 / 91,963 | 0.0% | 65,733 / 9,199 |
| 2 | Experience-first | 10% | 1615.2 | 1354.9 | 83.9% | 3009.5 / 2936.7 | 11.79 | 1,318,966 | 64,788 / 78,180 / 94,777 | 52.4% | 65,890 / 9,106 |
| 2 | Experience-first | 15% | 1616.2 | 1356.0 | 83.9% | 3012.4 / 2940.0 | 11.79 | 1,321,940 | 65,919 / 79,951 / 96,388 | 62.3% | 66,056 / 9,143 |
| 4 | Collection-first | none (0%) | 1456.7 | 1195.1 | 82.0% | 2660.4 / 2594.9 | 10.38 | 752,297 | 454 / 2,268 / 4,060 | 0.0% | 0 / 0 |
| 4 | Collection-first | 10% | 1456.5 | 1194.8 | 82.0% | 2659.4 / 2592.4 | 10.37 | 753,682 | 665 / 3,376 / 10,720 | 33.3% | 0 / 0 |
| 4 | Collection-first | 15% | 1456.8 | 1195.2 | 82.0% | 2659.7 / 2591.5 | 10.37 | 756,768 | 813 / 3,999 / 15,083 | 42.9% | 0 / 0 |
| 4 | Balanced | none (0%) | 1616.8 | 1356.6 | 83.9% | 3014.8 / 2941.7 | 11.80 | 1,008,773 | 46,826 / 57,623 / 68,562 | 0.0% | 50,341 / 5,623 |
| 4 | Balanced | 10% | 1614.8 | 1354.6 | 83.9% | 3009.8 / 2936.8 | 11.78 | 1,007,789 | 48,564 / 59,430 / 71,285 | 33.4% | 50,378 / 5,551 |
| 4 | Balanced | 15% | 1615.6 | 1355.4 | 83.9% | 3011.6 / 2939.1 | 11.79 | 1,010,981 | 49,233 / 61,203 / 74,162 | 42.9% | 50,479 / 5,624 |
| 4 | Savings + creative | none (0%) | 1457.3 | 1195.7 | 82.0% | 2661.9 / 2594.8 | 10.38 | 1,156,418 | 254,348 / 291,120 / 330,965 | 0.0% | 289,832 / 457 |
| 4 | Savings + creative | 10% | 1457.1 | 1195.5 | 82.0% | 2661.4 / 2596.4 | 10.39 | 1,156,351 | 256,244 / 292,448 / 333,388 | 33.3% | 290,401 / 447 |
| 4 | Savings + creative | 15% | 1456.6 | 1195.0 | 82.0% | 2659.3 / 2593.1 | 10.37 | 1,159,338 | 257,508 / 294,560 / 334,169 | 42.9% | 290,735 / 454 |
| 4 | Experience-first | none (0%) | 1615.7 | 1355.5 | 83.9% | 3012.7 / 2939.4 | 11.79 | 1,317,844 | 62,657 / 75,674 / 91,963 | 0.0% | 65,733 / 9,199 |
| 4 | Experience-first | 10% | 1616.7 | 1356.5 | 83.9% | 3014.2 / 2941.2 | 11.81 | 1,318,374 | 64,077 / 77,440 / 93,573 | 33.3% | 65,889 / 9,192 |
| 4 | Experience-first | 15% | 1616.6 | 1356.4 | 83.9% | 3013.1 / 2941.0 | 11.80 | 1,321,168 | 64,928 / 78,351 / 94,914 | 42.9% | 65,966 / 9,146 |
| 8 | Collection-first | none (0%) | 1456.7 | 1195.1 | 82.0% | 2660.4 / 2594.9 | 10.38 | 752,297 | 454 / 2,268 / 4,060 | 0.0% | 0 / 0 |
| 8 | Collection-first | 10% | 1457.3 | 1195.7 | 82.0% | 2661.8 / 2596.5 | 10.39 | 752,864 | 583 / 2,705 / 7,622 | 16.7% | 0 / 0 |
| 8 | Collection-first | 15% | 1457.9 | 1196.3 | 82.1% | 2662.9 / 2597.0 | 10.39 | 754,304 | 561 / 2,971 / 11,025 | 23.1% | 0 / 0 |
| 8 | Balanced | none (0%) | 1616.8 | 1356.6 | 83.9% | 3014.8 / 2941.7 | 11.80 | 1,008,773 | 46,826 / 57,623 / 68,562 | 0.0% | 50,341 / 5,623 |
| 8 | Balanced | 10% | 1614.2 | 1354.0 | 83.9% | 3007.7 / 2934.8 | 11.79 | 1,006,080 | 47,669 / 58,215 / 69,526 | 16.7% | 50,297 / 5,574 |
| 8 | Balanced | 15% | 1616.3 | 1356.1 | 83.9% | 3012.2 / 2939.7 | 11.80 | 1,008,701 | 48,114 / 58,910 / 70,866 | 23.1% | 50,400 / 5,679 |
| 8 | Savings + creative | none (0%) | 1457.3 | 1195.7 | 82.0% | 2661.9 / 2594.8 | 10.38 | 1,156,418 | 254,348 / 291,120 / 330,965 | 0.0% | 289,832 / 457 |
| 8 | Savings + creative | 10% | 1456.9 | 1195.3 | 82.0% | 2659.9 / 2594.8 | 10.38 | 1,156,006 | 254,798 / 291,512 / 331,210 | 16.7% | 290,030 / 453 |
| 8 | Savings + creative | 15% | 1456.5 | 1194.9 | 82.0% | 2659.3 / 2593.1 | 10.37 | 1,156,056 | 255,619 / 292,065 / 332,134 | 23.1% | 290,180 / 444 |
| 8 | Experience-first | none (0%) | 1615.7 | 1355.5 | 83.9% | 3012.7 / 2939.4 | 11.79 | 1,317,844 | 62,657 / 75,674 / 91,963 | 0.0% | 65,733 / 9,199 |
| 8 | Experience-first | 10% | 1614.0 | 1353.8 | 83.9% | 3008.0 / 2935.5 | 11.78 | 1,315,240 | 63,409 / 76,337 / 92,226 | 16.7% | 65,696 / 9,155 |
| 8 | Experience-first | 15% | 1617.5 | 1357.3 | 83.9% | 3016.0 / 2944.1 | 11.81 | 1,319,624 | 63,772 / 77,369 / 93,042 | 23.0% | 65,907 / 9,218 |
| 16 | Collection-first | none (0%) | 1456.7 | 1195.1 | 82.0% | 2660.4 / 2594.9 | 10.38 | 752,297 | 454 / 2,268 / 4,060 | 0.0% | 0 / 0 |
| 16 | Collection-first | 10% | 1457.7 | 1196.1 | 82.1% | 2662.6 / 2597.3 | 10.39 | 751,847 | 447 / 2,363 / 4,282 | 4.7% | 0 / 0 |
| 16 | Collection-first | 15% | 1456.7 | 1195.0 | 82.0% | 2660.1 / 2593.7 | 10.38 | 752,424 | 471 / 2,406 / 4,384 | 7.0% | 0 / 0 |
| 16 | Balanced | none (0%) | 1616.8 | 1356.6 | 83.9% | 3014.8 / 2941.7 | 11.80 | 1,008,773 | 46,826 / 57,623 / 68,562 | 0.0% | 50,341 / 5,623 |
| 16 | Balanced | 10% | 1615.7 | 1355.5 | 83.9% | 3011.3 / 2939.8 | 11.80 | 1,008,633 | 47,099 / 57,786 / 68,684 | 4.7% | 50,300 / 5,583 |
| 16 | Balanced | 15% | 1616.3 | 1356.1 | 83.9% | 3013.4 / 2940.4 | 11.80 | 1,007,745 | 47,320 / 57,883 / 68,616 | 6.9% | 50,331 / 5,667 |
| 16 | Savings + creative | none (0%) | 1457.3 | 1195.7 | 82.0% | 2661.9 / 2594.8 | 10.38 | 1,156,418 | 254,348 / 291,120 / 330,965 | 0.0% | 289,832 / 457 |
| 16 | Savings + creative | 10% | 1455.1 | 1193.5 | 82.0% | 2656.7 / 2591.4 | 10.37 | 1,154,624 | 254,669 / 290,706 / 329,386 | 4.8% | 289,411 / 450 |
| 16 | Savings + creative | 15% | 1457.0 | 1195.4 | 82.0% | 2660.8 / 2594.2 | 10.38 | 1,156,000 | 254,747 / 291,225 / 329,774 | 7.0% | 289,849 / 449 |
| 16 | Experience-first | none (0%) | 1615.7 | 1355.5 | 83.9% | 3012.7 / 2939.4 | 11.79 | 1,317,844 | 62,657 / 75,674 / 91,963 | 0.0% | 65,733 / 9,199 |
| 16 | Experience-first | 10% | 1615.7 | 1355.4 | 83.9% | 3012.3 / 2940.0 | 11.79 | 1,316,441 | 63,021 / 75,890 / 91,867 | 4.8% | 65,750 / 9,175 |
| 16 | Experience-first | 15% | 1616.7 | 1356.5 | 83.9% | 3014.5 / 2942.4 | 11.80 | 1,318,359 | 63,267 / 76,026 / 92,053 | 7.0% | 65,797 / 9,185 |

## 5. Actual catalog snapshot results (52 approved variants + currently acquirable rewards; not synthetic)

**Primary goal here** = own all 52 approved native variants + all 18 currently eligible habitat rewards + all 8 currently acquirable styles. Owning 18 rewards includes 9 decorative objects that do not occupy a tile; habitat copies from rolls can place tiles, so 36 placed tiles / 12 active creatures are tracked as capacity milestones rather than required for catalog completion. These numbers describe current content under candidate mechanics and are not approval to sell provisional rewards.

### 5.1 Completion distributions

| Play h/day | Strategy | Offline | N | Completed | P10 d | P50 d | P90 d | P95 d | P99 d | By day 30 | Core P50 d | Capacity reached |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | Collection-first | none (0%) | 10000 | 100.0% | 60.08 | 74.04 | 86.08 | 89.08 | 94.04 | 0.0% | 70.08 | 52.3% |
| 2 | Collection-first | 10% | 10000 | 100.0% | 29.08 | 36.04 | 42.04 | 43.04 | 45.08 | 10.6% | 34.04 | 51.7% |
| 2 | Collection-first | 15% | 10000 | 100.0% | 23.08 | 28.04 | 33.04 | 34.04 | 36.04 | 59.8% | 27.04 | 51.6% |
| 2 | Balanced | none (0%) | 10000 | 100.0% | 41.04 | 48.04 | 61.08 | 66.08 | 79.08 | 0.0% | 47.08 | 64.6% |
| 2 | Balanced | 10% | 10000 | 100.0% | 21.04 | 24.08 | 31.04 | 33.04 | 39.08 | 85.2% | 24.04 | 64.6% |
| 2 | Balanced | 15% | 10000 | 100.0% | 17.04 | 19.08 | 24.08 | 26.04 | 31.08 | 98.0% | 19.04 | 64.9% |
| 2 | Savings + creative | none (0%) | 10000 | 100.0% | 91.08 | 112.04 | 132.08 | 136.04 | 143.04 | 0.0% | 107.08 | 50.7% |
| 2 | Savings + creative | 10% | 10000 | 100.0% | 44.04 | 54.04 | 63.08 | 65.04 | 69.04 | 0.0% | 51.08 | 52.1% |
| 2 | Savings + creative | 15% | 10000 | 100.0% | 36.04 | 43.08 | 51.04 | 53.04 | 55.08 | 0.7% | 42.04 | 51.4% |
| 2 | Experience-first | none (0%) | 10000 | 100.0% | 53.08 | 63.04 | 80.05 | 86.13 | 104.04 | 0.0% | 62.08 | 65.1% |
| 2 | Experience-first | 10% | 10000 | 100.0% | 26.08 | 31.04 | 39.04 | 42.04 | 50.08 | 40.1% | 30.08 | 65.1% |
| 2 | Experience-first | 15% | 10000 | 100.0% | 22.04 | 25.08 | 32.04 | 34.04 | 40.09 | 79.3% | 25.04 | 64.4% |
| 4 | Collection-first | none (0%) | 10000 | 100.0% | 30.08 | 37.04 | 43.08 | 44.17 | 47.04 | 8.4% | 35.08 | 52.3% |
| 4 | Collection-first | 10% | 10000 | 100.0% | 20.13 | 25.04 | 29.08 | 30.04 | 31.17 | 93.0% | 24.04 | 51.6% |
| 4 | Collection-first | 15% | 10000 | 100.0% | 17.17 | 21.13 | 25.04 | 26.04 | 27.04 | 100.0% | 20.17 | 51.5% |
| 4 | Balanced | none (0%) | 10000 | 100.0% | 20.13 | 24.04 | 30.17 | 33.08 | 39.17 | 86.3% | 23.17 | 64.6% |
| 4 | Balanced | 10% | 10000 | 100.0% | 14.04 | 16.08 | 21.04 | 22.04 | 26.18 | 99.7% | 16.04 | 64.9% |
| 4 | Balanced | 15% | 10000 | 100.0% | 12.04 | 14.04 | 18.04 | 19.04 | 23.04 | 100.0% | 14.04 | 64.5% |
| 4 | Savings + creative | none (0%) | 10000 | 100.0% | 45.17 | 56.04 | 66.08 | 68.04 | 71.13 | 0.0% | 53.17 | 50.7% |
| 4 | Savings + creative | 10% | 10000 | 100.0% | 31.04 | 38.04 | 45.04 | 46.04 | 48.13 | 5.0% | 36.08 | 52.0% |
| 4 | Savings + creative | 15% | 10000 | 100.0% | 27.04 | 33.04 | 38.13 | 39.17 | 41.17 | 27.2% | 31.13 | 52.1% |
| 4 | Experience-first | none (0%) | 10000 | 100.0% | 26.17 | 31.13 | 40.05 | 43.09 | 52.04 | 36.5% | 31.08 | 65.1% |
| 4 | Experience-first | 10% | 10000 | 100.0% | 18.17 | 21.17 | 27.08 | 29.08 | 35.04 | 95.5% | 21.13 | 64.4% |
| 4 | Experience-first | 15% | 10000 | 100.0% | 16.04 | 19.04 | 24.04 | 25.13 | 30.13 | 98.5% | 18.17 | 65.2% |
| 8 | Collection-first | none (0%) | 10000 | 100.0% | 15.08 | 18.21 | 21.25 | 22.17 | 23.21 | 100.0% | 17.25 | 52.3% |
| 8 | Collection-first | 10% | 10000 | 100.0% | 12.29 | 15.21 | 18.08 | 18.29 | 19.25 | 100.0% | 14.33 | 51.4% |
| 8 | Collection-first | 15% | 10000 | 100.0% | 11.33 | 14.13 | 16.33 | 17.13 | 18.08 | 100.0% | 13.29 | 51.7% |
| 8 | Balanced | none (0%) | 10000 | 100.0% | 10.13 | 12.04 | 15.17 | 16.25 | 19.33 | 100.0% | 11.33 | 64.6% |
| 8 | Balanced | 10% | 10000 | 100.0% | 8.29 | 10.08 | 13.04 | 14.04 | 16.34 | 100.0% | 10.04 | 64.5% |
| 8 | Balanced | 15% | 10000 | 100.0% | 8.04 | 9.21 | 12.04 | 13.04 | 15.25 | 100.0% | 9.17 | 65.3% |
| 8 | Savings + creative | none (0%) | 10000 | 100.0% | 22.33 | 28.04 | 33.08 | 34.04 | 35.29 | 65.5% | 26.33 | 50.7% |
| 8 | Savings + creative | 10% | 10000 | 100.0% | 19.13 | 23.17 | 27.29 | 28.21 | 30.04 | 98.9% | 22.21 | 52.0% |
| 8 | Savings + creative | 15% | 10000 | 100.0% | 17.33 | 21.33 | 25.29 | 26.21 | 27.33 | 100.0% | 21.04 | 51.5% |
| 8 | Experience-first | none (0%) | 10000 | 100.0% | 13.17 | 15.29 | 20.05 | 21.25 | 26.04 | 99.8% | 15.25 | 65.1% |
| 8 | Experience-first | 10% | 10000 | 100.0% | 11.13 | 13.13 | 16.33 | 18.04 | 21.25 | 100.0% | 13.08 | 65.8% |
| 8 | Experience-first | 15% | 10000 | 100.0% | 10.25 | 12.17 | 15.29 | 17.04 | 20.08 | 100.0% | 12.08 | 64.2% |
| 16 | Collection-first | none (0%) | 10000 | 100.0% | 7.42 | 9.21 | 10.58 | 11.17 | 11.54 | 100.0% | 8.58 | 52.3% |
| 16 | Collection-first | 10% | 10000 | 100.0% | 7.17 | 8.58 | 10.29 | 10.50 | 11.21 | 100.0% | 8.33 | 52.4% |
| 16 | Collection-first | 15% | 10000 | 100.0% | 7.08 | 8.46 | 10.13 | 10.33 | 11.04 | 100.0% | 8.21 | 51.8% |
| 16 | Balanced | none (0%) | 10000 | 100.0% | 5.13 | 6.04 | 7.50 | 8.25 | 9.67 | 100.0% | 5.67 | 64.6% |
| 16 | Balanced | 10% | 10000 | 100.0% | 5.04 | 5.58 | 7.29 | 8.04 | 9.42 | 100.0% | 5.54 | 63.9% |
| 16 | Balanced | 15% | 10000 | 100.0% | 4.63 | 5.50 | 7.21 | 7.63 | 9.17 | 100.0% | 5.46 | 64.7% |
| 16 | Savings + creative | none (0%) | 10000 | 100.0% | 11.33 | 14.04 | 16.42 | 17.04 | 17.63 | 100.0% | 13.33 | 50.7% |
| 16 | Savings + creative | 10% | 10000 | 100.0% | 10.67 | 13.25 | 15.58 | 16.17 | 17.13 | 100.0% | 12.58 | 51.8% |
| 16 | Savings + creative | 15% | 10000 | 100.0% | 10.50 | 13.04 | 15.33 | 15.67 | 16.50 | 100.0% | 12.38 | 52.0% |
| 16 | Experience-first | none (0%) | 10000 | 100.0% | 6.50 | 7.63 | 10.05 | 10.59 | 13.04 | 100.0% | 7.58 | 65.1% |
| 16 | Experience-first | 10% | 10000 | 100.0% | 6.33 | 7.38 | 9.42 | 10.21 | 12.25 | 100.0% | 7.33 | 65.3% |
| 16 | Experience-first | 15% | 10000 | 100.0% | 6.25 | 7.33 | 9.33 | 10.13 | 12.21 | 100.0% | 7.25 | 64.0% |

### 5.2 Pulls, duplicates, Stardust, earned/spent and final balances

| Play h/day | Strategy | Offline | Pulls mean | Duplicates mean | Duplicate rate | Stardust earned / spent | Exchanges mean | Lifetime earned P50 | Final Dew balance P10 / P50 / P90 | Offline share of income | Savings / optional left mean |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | Collection-first | none (0%) | 323.3 | 248.4 | 76.8% | 546.2 / 488.0 | 2.15 | 184,357 | 362 / 1,808 / 3,697 | 0.0% | 0 / 0 |
| 2 | Collection-first | 10% | 322.7 | 247.8 | 76.8% | 544.6 / 486.0 | 2.14 | 187,486 | 742 / 4,134 / 10,879 | 52.5% | 0 / 0 |
| 2 | Collection-first | 15% | 322.8 | 247.9 | 76.8% | 545.2 / 485.7 | 2.14 | 190,080 | 977 / 5,922 / 14,528 | 62.4% | 0 / 0 |
| 2 | Balanced | none (0%) | 337.9 | 262.9 | 77.8% | 573.7 / 493.5 | 1.98 | 220,585 | 12,305 / 16,749 / 25,032 | 0.0% | 11,656 / 4,324 |
| 2 | Balanced | 10% | 337.2 | 262.2 | 77.8% | 572.3 / 492.3 | 1.97 | 224,155 | 13,424 / 19,979 / 28,748 | 52.4% | 11,793 / 4,387 |
| 2 | Balanced | 15% | 337.4 | 262.4 | 77.8% | 572.4 / 491.4 | 1.97 | 225,611 | 13,923 / 21,869 / 32,046 | 62.3% | 11,896 / 4,468 |
| 2 | Savings + creative | none (0%) | 322.1 | 247.3 | 76.8% | 543.8 / 485.8 | 2.15 | 282,429 | 61,147 / 72,233 / 92,066 | 0.0% | 72,643 / 444 |
| 2 | Savings + creative | 10% | 322.4 | 247.6 | 76.8% | 544.2 / 486.3 | 2.14 | 285,568 | 64,085 / 75,455 / 94,962 | 52.4% | 73,483 / 450 |
| 2 | Savings + creative | 15% | 323.0 | 248.2 | 76.8% | 545.3 / 486.4 | 2.13 | 287,842 | 65,093 / 77,421 / 97,281 | 62.3% | 74,123 / 451 |
| 2 | Experience-first | none (0%) | 338.2 | 263.2 | 77.8% | 574.3 / 494.2 | 1.98 | 287,430 | 15,549 / 20,663 / 36,588 | 0.0% | 15,220 / 6,956 |
| 2 | Experience-first | 10% | 338.0 | 262.9 | 77.8% | 573.5 / 493.9 | 1.98 | 291,243 | 16,637 / 23,519 / 38,553 | 52.4% | 15,373 / 6,883 |
| 2 | Experience-first | 15% | 338.1 | 263.1 | 77.8% | 574.2 / 493.4 | 1.98 | 293,469 | 17,181 / 25,351 / 40,037 | 62.3% | 15,481 / 6,943 |
| 4 | Collection-first | none (0%) | 323.3 | 248.4 | 76.8% | 546.2 / 488.0 | 2.15 | 184,357 | 362 / 1,808 / 3,697 | 0.0% | 0 / 0 |
| 4 | Collection-first | 10% | 323.0 | 248.1 | 76.8% | 545.0 / 486.9 | 2.14 | 186,442 | 549 / 2,788 / 9,180 | 33.3% | 0 / 0 |
| 4 | Collection-first | 15% | 322.8 | 247.9 | 76.8% | 544.9 / 487.0 | 2.15 | 187,989 | 631 / 3,263 / 12,781 | 42.9% | 0 / 0 |
| 4 | Balanced | none (0%) | 337.9 | 262.9 | 77.8% | 573.7 / 493.5 | 1.98 | 220,585 | 12,305 / 16,749 / 25,032 | 0.0% | 11,656 / 4,324 |
| 4 | Balanced | 10% | 337.2 | 262.2 | 77.7% | 572.2 / 491.7 | 1.97 | 222,197 | 12,950 / 18,561 / 27,250 | 33.5% | 11,728 / 4,343 |
| 4 | Balanced | 15% | 337.5 | 262.5 | 77.8% | 572.9 / 493.2 | 1.98 | 224,319 | 13,025 / 19,629 / 29,244 | 43.0% | 11,800 / 4,409 |
| 4 | Savings + creative | none (0%) | 322.1 | 247.3 | 76.8% | 543.8 / 485.8 | 2.15 | 282,429 | 61,147 / 72,233 / 92,066 | 0.0% | 72,643 / 444 |
| 4 | Savings + creative | 10% | 322.5 | 247.6 | 76.8% | 544.4 / 484.9 | 2.15 | 284,108 | 62,882 / 74,180 / 93,900 | 33.4% | 73,177 / 449 |
| 4 | Savings + creative | 15% | 321.9 | 247.1 | 76.7% | 542.7 / 485.3 | 2.15 | 285,410 | 63,632 / 75,349 / 94,942 | 43.0% | 73,369 / 448 |
| 4 | Experience-first | none (0%) | 338.2 | 263.2 | 77.8% | 574.3 / 494.2 | 1.98 | 287,430 | 15,549 / 20,663 / 36,588 | 0.0% | 15,220 / 6,956 |
| 4 | Experience-first | 10% | 337.7 | 262.7 | 77.8% | 573.5 / 494.4 | 1.98 | 289,196 | 16,031 / 22,363 / 37,537 | 33.4% | 15,295 / 6,832 |
| 4 | Experience-first | 15% | 337.3 | 262.2 | 77.8% | 572.5 / 493.2 | 1.98 | 290,753 | 16,424 / 23,801 / 38,744 | 43.0% | 15,345 / 6,920 |
| 8 | Collection-first | none (0%) | 323.3 | 248.4 | 76.8% | 546.2 / 488.0 | 2.15 | 184,357 | 362 / 1,808 / 3,697 | 0.0% | 0 / 0 |
| 8 | Collection-first | 10% | 322.4 | 247.6 | 76.8% | 543.9 / 485.0 | 2.15 | 185,311 | 414 / 2,135 / 6,286 | 16.8% | 0 / 0 |
| 8 | Collection-first | 15% | 322.6 | 247.7 | 76.8% | 544.4 / 486.6 | 2.16 | 186,081 | 451 / 2,320 / 8,826 | 23.4% | 0 / 0 |
| 8 | Balanced | none (0%) | 337.9 | 262.9 | 77.8% | 573.7 / 493.5 | 1.98 | 220,585 | 12,305 / 16,749 / 25,032 | 0.0% | 11,656 / 4,324 |
| 8 | Balanced | 10% | 338.0 | 263.0 | 77.8% | 573.8 / 493.7 | 1.98 | 221,159 | 12,604 / 17,491 / 25,981 | 16.6% | 11,700 / 4,340 |
| 8 | Balanced | 15% | 337.4 | 262.4 | 77.8% | 572.9 / 492.6 | 1.97 | 222,641 | 12,735 / 18,206 / 26,815 | 23.1% | 11,713 / 4,389 |
| 8 | Savings + creative | none (0%) | 322.1 | 247.3 | 76.8% | 543.8 / 485.8 | 2.15 | 282,429 | 61,147 / 72,233 / 92,066 | 0.0% | 72,643 / 444 |
| 8 | Savings + creative | 10% | 322.0 | 247.1 | 76.8% | 543.1 / 484.7 | 2.15 | 283,212 | 61,834 / 73,016 / 92,596 | 16.6% | 72,792 / 446 |
| 8 | Savings + creative | 15% | 322.5 | 247.6 | 76.8% | 544.2 / 485.7 | 2.15 | 284,067 | 62,257 / 73,840 / 93,402 | 23.1% | 73,089 / 449 |
| 8 | Experience-first | none (0%) | 338.2 | 263.2 | 77.8% | 574.3 / 494.2 | 1.98 | 287,430 | 15,549 / 20,663 / 36,588 | 0.0% | 15,220 / 6,956 |
| 8 | Experience-first | 10% | 336.9 | 261.9 | 77.7% | 571.3 / 490.5 | 1.96 | 288,461 | 15,842 / 21,441 / 36,697 | 16.6% | 15,205 / 6,899 |
| 8 | Experience-first | 15% | 337.8 | 262.8 | 77.8% | 573.3 / 492.8 | 1.97 | 289,056 | 15,865 / 22,140 / 38,225 | 23.1% | 15,281 / 7,015 |
| 16 | Collection-first | none (0%) | 323.3 | 248.4 | 76.8% | 546.2 / 488.0 | 2.15 | 184,357 | 362 / 1,808 / 3,697 | 0.0% | 0 / 0 |
| 16 | Collection-first | 10% | 322.3 | 247.4 | 76.8% | 543.5 / 485.1 | 2.15 | 184,271 | 357 / 1,854 / 3,992 | 4.7% | 0 / 0 |
| 16 | Collection-first | 15% | 322.6 | 247.7 | 76.8% | 544.4 / 485.2 | 2.14 | 184,575 | 396 / 1,928 / 4,201 | 6.9% | 0 / 0 |
| 16 | Balanced | none (0%) | 337.9 | 262.9 | 77.8% | 573.7 / 493.5 | 1.98 | 220,585 | 12,305 / 16,749 / 25,032 | 0.0% | 11,656 / 4,324 |
| 16 | Balanced | 10% | 337.7 | 262.7 | 77.8% | 573.4 / 494.2 | 1.98 | 220,537 | 12,404 / 16,911 / 25,163 | 4.7% | 11,655 / 4,341 |
| 16 | Balanced | 15% | 337.5 | 262.5 | 77.8% | 572.8 / 492.8 | 1.97 | 220,544 | 12,437 / 17,024 / 25,535 | 6.9% | 11,653 / 4,355 |
| 16 | Savings + creative | none (0%) | 322.1 | 247.3 | 76.8% | 543.8 / 485.8 | 2.15 | 282,429 | 61,147 / 72,233 / 92,066 | 0.0% | 72,643 / 444 |
| 16 | Savings + creative | 10% | 322.3 | 247.5 | 76.8% | 543.7 / 485.4 | 2.14 | 282,153 | 61,199 / 72,308 / 92,313 | 4.7% | 72,707 / 450 |
| 16 | Savings + creative | 15% | 322.1 | 247.2 | 76.8% | 543.8 / 485.9 | 2.14 | 282,574 | 61,064 / 72,490 / 92,353 | 7.0% | 72,675 / 448 |
| 16 | Experience-first | none (0%) | 338.2 | 263.2 | 77.8% | 574.3 / 494.2 | 1.98 | 287,430 | 15,549 / 20,663 / 36,588 | 0.0% | 15,220 / 6,956 |
| 16 | Experience-first | 10% | 337.9 | 262.9 | 77.8% | 574.0 / 494.6 | 1.98 | 287,682 | 15,500 / 20,721 / 35,913 | 4.7% | 15,216 / 6,814 |
| 16 | Experience-first | 15% | 338.9 | 263.8 | 77.9% | 576.1 / 496.5 | 1.99 | 288,218 | 15,641 / 20,948 / 36,612 | 6.9% | 15,271 / 6,899 |

## 6. Detailed evidence at reference cells

### 6.1 SYNTHETIC full base · 8 h/day · Collection-first · offline 15% (diligent reference)

Cell: synthetic-full-base-v1 · 8 h/day · Collection-first · offline 15% · N=10000 · configHash `6b6fbfed41e1b7c315d71a47308cee20f2b959343b313b2bc7f09329bda47151`

**Completion:** 10000/10000 reached the primary goal within 365 days (100.0%). P10/P50/P90/P95/P99 = 24.04 / 27.13 / 30.04 / 30.33 / 32.04 days; mean 26.95; min/max 17.25 / 34.25. By day 30: **88.4%**.

| Completion checkpoint | Share of all runs complete |
| --- | --- |
| Day 5 | 0.0% |
| Day 10 | 0.0% |
| Day 15 | 0.0% |
| Day 20 | 0.1% |
| Day 25 | 16.0% |
| Day 30 | 88.4% |
| Day 45 | 100.0% |
| Day 60 | 100.0% |
| Day 90 | 100.0% |
| Day 120 | 100.0% |
| Day 180 | 100.0% |
| Day 270 | 100.0% |
| Day 365 | 100.0% |

| Component first completed | Reached share | P10 d | P50 d | P90 d | Mean d |
| --- | --- | --- | --- | --- | --- |
| Direction-enumerated core (creatures+habitat+capacity for synthetic; excludes styles) | 100.0% | 18.04 | 21.04 | 22.29 | 20.52 |
| All creature variants | 100.0% | 11.17 | 14.21 | 16.04 | 13.91 |
| All habitat rewards / tiles | 100.0% | 18.04 | 21.04 | 22.29 | 20.52 |
| All styles | 100.0% | 24.04 | 27.13 | 30.04 | 26.95 |
| 36 placed tiles + 12 active creatures | 100.0% | 12.04 | 15.13 | 16.25 | 14.52 |

**Expansion / capacity milestones** (fractional day; reached share counts runs that got there before stopping):

| Milestone | Reached share | P50 d | P90 d | Mean d |
| --- | --- | --- | --- | --- |
| Expansion tier 1 purchased | 100.0% | 0.08 | 0.08 | 0.08 |
| Expansion tier 2 purchased | 100.0% | 0.17 | 0.17 | 0.16 |
| Expansion tier 3 purchased | 100.0% | 1.04 | 1.04 | 1.03 |
| 18 placed tiles | 100.0% | 15.04 | 16.13 | 14.22 |
| 27 placed tiles | 100.0% | 15.04 | 16.21 | 14.42 |
| 36 placed tiles | 100.0% | 15.13 | 16.25 | 14.52 |
| Usable active cap 3 | 100.0% | 0.08 | 0.08 | 0.08 |
| Usable active cap 6 | 100.0% | 15.04 | 16.13 | 14.22 |
| Usable active cap 9 | 100.0% | 15.04 | 16.21 | 14.42 |
| Usable active cap 12 | 100.0% | 15.13 | 16.25 | 14.52 |
| 12 active creatures producing | 100.0% | 15.13 | 16.25 | 14.52 |

Mean tiers purchased by day 30: 3.00; final mean 3.00. Expansion fee share of Dew spent: 0.37%.

**Pulls, new items and duplicates by machine** (means per run; rarity columns C / U / R / E / L):

| Machine | Pulls by rarity | Pulls total | New from pulls by rarity | Duplicates by rarity |
| --- | --- | --- | --- | --- |
| creature | 125.6 / 70.1 / 37.6 / 19.8 / 5.6 | 258.7 | 20.0 / 14.0 / 10.0 / 8.0 / 5.6 | 105.6 / 56.1 / 27.6 / 11.8 / 0.0 |
| habitat | 331.4 / 185.7 / 111.6 / 53.4 / 12.4 | 694.5 | 51.0 / 34.0 / 34.0 / 17.0 / 12.0 | 280.4 / 151.7 / 77.6 / 36.4 / 0.4 |
| style | 252.3 / 141.2 / 75.8 / 30.3 / 5.1 | 504.7 | 15.0 / 13.0 / 13.0 / 10.0 / 5.1 | 237.3 / 128.2 / 62.8 / 20.3 / 0.0 |

Total pulls mean 1457.9; total duplicates mean 1196.3 (P10/P50/P90 1026 / 1194 / 1372); duplicate rate 82.06% of pulls. Duplicate mix by rarity (mean count): C 623.3, U 336.1, R 168.0, E 68.5, L 0.4.

**Pity forced by elapsed counters (mean per run):** creature epic+ 4.59, creature legendary 2.97, habitat rare+ 10.21, habitat epic+ 12.08, habitat legendary 5.45; total 35.31. These count draws where the hard pity threshold supplied a tier higher than the natural roll, not every high-rarity hit.

**Stardust:** earned mean 2662.9, spent mean 2597.0, final balance P10/P50/P90 0.0 / 11.0 / 203.0. Exchanges total mean 10.39: by rarity C/U/R/E/L 0.00 / 0.00 / 0.00 / 0.00 / 10.39; by machine creature/habitat/style 1.44 / 5.00 / 3.95.

**Dew spending mix and final balances** (means per run at completion/censor; final balance = unspent wallet + savings + optional fund):

| Sink | Mean Dew spent | Share of total spent |
| --- | --- | --- |
| Creature pulls | 155,235 | 20.63% |
| Habitat pulls | 291,710 | 38.77% |
| Style pulls | 302,800 | 40.24% |
| Expansion tiers | 2,750 | 0.37% |
| Creative duplicates | 0 | 0.00% |
| Experiences / festivals | 0 | 0.00% |

Lifetime Dew earned P10/P50/P90 660,022 / 754,304 / 856,848 (mean 756,624); final Dew balance P10/P50/P90/P95/P99 561 / 2,971 / 11,025 / 13,208 / 14,928 (mean 4,128). Final balance composition means: spendable wallet 4,128, savings kept 0, optional fund left 0.

**Offline and lucky events:** offline earned mean 174,944 Dew; offline share of total lifetime income P10/P50/P90 22.5% / 23.1% / 23.7% (aggregate ratio 23.12%). Lucky windfalls mean 6.52 events and 17,398 Dew (2.30% of lifetime income).

**Optional purchases:** none by strategy (0 Dew on creative duplicates or experiences).

**Final state means:** tiers purchased 3.00/3, placed active tiles 36.00, usable active cap 12.00, active creatures producing 12.00, creatures owned 60.00, habitat items owned 162.00, styles owned 60.00.

**Day-30 snapshot for the 1161 runs still collecting at the end of day 30** (runs that finished earlier are represented by their completion-time final balances above; no post-completion income is invented): means — lifetime earned 838,041, offline earned 197,979, wallet 11,173, savings 0, optional fund 0, Dew balance 11,173, Stardust balance 137, spent total 826,867, tiers purchased 3.00, active tiles 36.0, active cap 12.0, active creatures 12.0, owned creatures 60.0, habitat items 162.0, styles 58.3, pulls creature/habitat/style 285.7 / 722.9 / 581.8, duplicates 1331.5, exchanges 11.33. Median Dew balance 11,175; median Stardust balance 144.

### 6.2 SYNTHETIC full base · 8 h/day · Balanced · offline 15%

Cell: synthetic-full-base-v1 · 8 h/day · Balanced · offline 15% · N=10000 · configHash `f283d20e4c9189216604ad94570389562356e776d4b927d7c41dfa243053216a`

**Completion:** 10000/10000 reached the primary goal within 365 days (100.0%). P10/P50/P90/P95/P99 = 21.04 / 24.25 / 28.04 / 29.04 / 30.33 days; mean 24.37; min/max 15.04 / 34.13. By day 30: **97.8%**.

| Completion checkpoint | Share of all runs complete |
| --- | --- |
| Day 5 | 0.0% |
| Day 10 | 0.0% |
| Day 15 | 0.0% |
| Day 20 | 4.3% |
| Day 25 | 53.9% |
| Day 30 | 97.8% |
| Day 45 | 100.0% |
| Day 60 | 100.0% |
| Day 90 | 100.0% |
| Day 120 | 100.0% |
| Day 180 | 100.0% |
| Day 270 | 100.0% |
| Day 365 | 100.0% |

| Component first completed | Reached share | P10 d | P50 d | P90 d | Mean d |
| --- | --- | --- | --- | --- | --- |
| Direction-enumerated core (creatures+habitat+capacity for synthetic; excludes styles) | 100.0% | 20.08 | 22.21 | 24.25 | 22.27 |
| All creature variants | 100.0% | 9.29 | 10.33 | 12.04 | 10.61 |
| All habitat rewards / tiles | 100.0% | 20.08 | 22.21 | 24.25 | 22.27 |
| All styles | 100.0% | 20.04 | 24.25 | 28.04 | 24.02 |
| 36 placed tiles + 12 active creatures | 100.0% | 3.33 | 4.04 | 4.08 | 3.94 |

**Expansion / capacity milestones** (fractional day; reached share counts runs that got there before stopping):

| Milestone | Reached share | P50 d | P90 d | Mean d |
| --- | --- | --- | --- | --- |
| Expansion tier 1 purchased | 100.0% | 0.08 | 0.08 | 0.08 |
| Expansion tier 2 purchased | 100.0% | 0.33 | 0.33 | 0.32 |
| Expansion tier 3 purchased | 100.0% | 1.04 | 1.04 | 1.04 |
| 18 placed tiles | 100.0% | 2.25 | 2.29 | 2.24 |
| 27 placed tiles | 100.0% | 3.21 | 3.25 | 3.18 |
| 36 placed tiles | 100.0% | 4.04 | 4.08 | 3.94 |
| Usable active cap 3 | 100.0% | 0.08 | 0.08 | 0.08 |
| Usable active cap 6 | 100.0% | 2.25 | 2.29 | 2.24 |
| Usable active cap 9 | 100.0% | 3.21 | 3.25 | 3.18 |
| Usable active cap 12 | 100.0% | 4.04 | 4.08 | 3.94 |
| 12 active creatures producing | 100.0% | 4.04 | 4.08 | 3.94 |

Mean tiers purchased by day 30: 3.00; final mean 3.00. Expansion fee share of Dew spent: 0.29%.

**Pulls, new items and duplicates by machine** (means per run; rarity columns C / U / R / E / L):

| Machine | Pulls by rarity | Pulls total | New from pulls by rarity | Duplicates by rarity |
| --- | --- | --- | --- | --- |
| creature | 89.9 / 50.4 / 26.9 / 14.2 / 3.9 | 185.2 | 20.0 / 14.0 / 10.0 / 8.0 / 3.9 | 69.9 / 36.4 / 16.9 / 6.2 / 0.0 |
| habitat | 316.7 / 177.5 / 106.7 / 50.9 / 10.2 | 661.9 | 51.0 / 34.0 / 34.0 / 17.0 / 9.7 | 265.7 / 143.5 / 72.7 / 33.9 / 0.5 |
| style | 384.8 / 215.3 / 115.4 / 46.0 / 7.7 | 769.2 | 15.0 / 13.0 / 13.0 / 10.0 / 7.7 | 369.8 / 202.3 / 102.4 / 36.0 / 0.0 |

Total pulls mean 1616.3; total duplicates mean 1356.1 (P10/P50/P90 1117 / 1356 / 1591); duplicate rate 83.90% of pulls. Duplicate mix by rarity (mean count): C 705.3, U 382.1, R 192.0, E 76.1, L 0.5.

**Pity forced by elapsed counters (mean per run):** creature epic+ 3.23, creature legendary 2.00, habitat rare+ 9.73, habitat epic+ 11.47, habitat legendary 3.58; total 30.02. These count draws where the hard pity threshold supplied a tier higher than the natural roll, not every high-rarity hit.

**Stardust:** earned mean 3012.2, spent mean 2939.7, final balance P10/P50/P90 0.0 / 31.0 / 206.0. Exchanges total mean 11.80: by rarity C/U/R/E/L 0.01 / 0.01 / 0.02 / 0.01 / 11.75; by machine creature/habitat/style 3.12 / 7.38 / 1.30.

**Dew spending mix and final balances** (means per run at completion/censor; final balance = unspent wallet + savings + optional fund):

| Sink | Mean Dew spent | Share of total spent |
| --- | --- | --- |
| Creature pulls | 111,110 | 11.71% |
| Habitat pulls | 277,992 | 29.31% |
| Style pulls | 461,535 | 48.66% |
| Expansion tiers | 2,750 | 0.29% |
| Creative duplicates | 4,064 | 0.43% |
| Experiences / festivals | 91,058 | 9.60% |

Lifetime Dew earned P10/P50/P90 845,517 / 1,008,701 / 1,168,659 (mean 1,008,004); final Dew balance P10/P50/P90/P95/P99 48,114 / 58,910 / 70,866 / 74,899 / 82,064 (mean 59,496). Final balance composition means: spendable wallet 3,417, savings kept 50,400, optional fund left 5,679.

**Offline and lucky events:** offline earned mean 232,604 Dew; offline share of total lifetime income P10/P50/P90 22.6% / 23.1% / 23.5% (aggregate ratio 23.08%). Lucky windfalls mean 5.91 events and 23,234 Dew (2.30% of lifetime income).

**Optional purchases (mean counts per run):** creative_300 ×1.97, creative_600 ×1.96, creative_1200 ×1.92, experience_picnic ×1.96, experience_garden_party ×1.93, experience_birthday ×1.84, experience_blossom ×1.64, experience_lantern ×1.28, experience_stargazing ×1.04, experience_grand_festival ×0.97. Optional spend means: creative 4,064, experiences 91,058.

**Final state means:** tiers purchased 3.00/3, placed active tiles 36.00, usable active cap 12.00, active creatures producing 12.00, creatures owned 60.00, habitat items owned 162.00, styles owned 60.00.

**Day-30 snapshot for the 219 runs still collecting at the end of day 30** (runs that finished earlier are represented by their completion-time final balances above; no post-completion income is invented): means — lifetime earned 1,260,403, offline earned 295,010, wallet 9,548, savings 63,020, optional fund 2,977, Dew balance 75,545, Stardust balance 135, spent total 1,184,857, tiers purchased 3.00, active tiles 36.0, active cap 12.0, active creatures 12.0, owned creatures 60.0, habitat items 162.0, styles 58.4, pulls creature/habitat/style 191.3 / 715.4 / 1073.0, duplicates 1724.2, exchanges 14.87. Median Dew balance 75,411; median Stardust balance 141.

### 6.3 ACTUAL catalog snapshot · 8 h/day · Collection-first · offline 15%

Cell: actual-catalog-snapshot-2026-12-16 · 8 h/day · Collection-first · offline 15% · N=10000 · configHash `25e4e4ee60da5af21d159eca3b6616f34ebc4e4834957f65ee9f7ea2a35d6468`

**Completion:** 10000/10000 reached the primary goal within 365 days (100.0%). P10/P50/P90/P95/P99 = 11.33 / 14.13 / 16.33 / 17.13 / 18.08 days; mean 14.15; min/max 7.17 / 19.21. By day 30: **100.0%**.

| Completion checkpoint | Share of all runs complete |
| --- | --- |
| Day 5 | 0.0% |
| Day 10 | 0.7% |
| Day 15 | 57.9% |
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
| Direction-enumerated core (creatures+habitat+capacity for synthetic; excludes styles) | 100.0% | 11.04 | 13.29 | 15.29 | 13.30 |
| All creature variants | 100.0% | 10.04 | 12.29 | 14.29 | 12.26 |
| All habitat rewards / tiles | 100.0% | 11.04 | 13.29 | 15.29 | 13.30 |
| All styles | 100.0% | 11.33 | 14.13 | 16.33 | 14.15 |
| 36 placed tiles + 12 active creatures | 51.7% | 11.04 | 13.08 | 15.27 | 13.05 |

**Expansion / capacity milestones** (fractional day; reached share counts runs that got there before stopping):

| Milestone | Reached share | P50 d | P90 d | Mean d |
| --- | --- | --- | --- | --- |
| Expansion tier 1 purchased | 100.0% | 0.08 | 0.08 | 0.08 |
| Expansion tier 2 purchased | 100.0% | 0.17 | 0.17 | 0.16 |
| Expansion tier 3 purchased | 100.0% | 1.04 | 1.04 | 1.03 |
| 18 placed tiles | 100.0% | 13.08 | 15.08 | 12.81 |
| 27 placed tiles | 100.0% | 12.29 | 15.17 | 10.49 |
| 36 placed tiles | 100.0% | 10.08 | 15.04 | 6.26 |
| Usable active cap 3 | 100.0% | 0.08 | 0.08 | 0.08 |
| Usable active cap 6 | 100.0% | 13.08 | 15.08 | 12.81 |
| Usable active cap 9 | 100.0% | 12.29 | 15.17 | 10.49 |
| Usable active cap 12 | 100.0% | 10.08 | 15.04 | 6.26 |
| 12 active creatures producing | 100.0% | 10.08 | 15.04 | 6.26 |

Mean tiers purchased by day 30: 3.00; final mean 3.00. Expansion fee share of Dew spent: 1.46%.

**Pulls, new items and duplicates by machine** (means per run; rarity columns C / U / R / E / L):

| Machine | Pulls by rarity | Pulls total | New from pulls by rarity | Duplicates by rarity |
| --- | --- | --- | --- | --- |
| creature | 109.4 / 61.1 / 32.7 / 17.3 / 4.9 | 225.3 | 17.0 / 12.0 / 9.0 / 7.0 / 4.9 | 92.4 / 49.1 / 23.7 / 10.3 / 0.0 |
| habitat | 22.4 / 12.6 / 7.5 / 3.6 / 0.8 | 47.0 | 7.0 / 4.0 / 4.0 / 2.0 / 0.8 | 15.4 / 8.6 / 3.5 / 1.6 / 0.1 |
| style | 25.1 / 14.1 / 7.5 / 3.0 / 0.5 | 50.3 | 2.0 / 2.0 / 1.9 / 0.9 / 0.5 | 23.1 / 12.2 / 5.6 / 2.1 / 0.0 |

Total pulls mean 322.6; total duplicates mean 247.7 (P10/P50/P90 192 / 238 / 326); duplicate rate 76.80% of pulls. Duplicate mix by rarity (mean count): C 130.9, U 69.9, R 32.9, E 14.0, L 0.1.

**Pity forced by elapsed counters (mean per run):** creature epic+ 4.00, creature legendary 2.59, habitat rare+ 0.69, habitat epic+ 0.83, habitat legendary 0.37; total 8.49. These count draws where the hard pity threshold supplied a tier higher than the natural roll, not every high-rarity hit.

**Stardust:** earned mean 544.4, spent mean 486.6, final balance P10/P50/P90 0.0 / 9.0 / 194.0. Exchanges total mean 2.16: by rarity C/U/R/E/L 0.02 / 0.04 / 0.12 / 0.10 / 1.89; by machine creature/habitat/style 1.15 / 0.22 / 0.79.

**Dew spending mix and final balances** (means per run at completion/censor; final balance = unspent wallet + savings + optional fund):

| Sink | Mean Dew spent | Share of total spent |
| --- | --- | --- |
| Creature pulls | 135,208 | 71.98% |
| Habitat pulls | 19,734 | 10.51% |
| Style pulls | 30,157 | 16.05% |
| Expansion tiers | 2,750 | 1.46% |
| Creative duplicates | 0 | 0.00% |
| Experiences / festivals | 0 | 0.00% |

Lifetime Dew earned P10/P50/P90 157,594 / 186,081 / 237,535 (mean 191,310); final Dew balance P10/P50/P90/P95/P99 451 / 2,320 / 8,826 / 11,320 / 14,418 (mean 3,461). Final balance composition means: spendable wallet 3,461, savings kept 0, optional fund left 0.

**Offline and lucky events:** offline earned mean 44,480 Dew; offline share of total lifetime income P10/P50/P90 21.4% / 23.4% / 24.9% (aggregate ratio 23.25%). Lucky windfalls mean 3.46 events and 4,404 Dew (2.30% of lifetime income).

**Optional purchases:** none by strategy (0 Dew on creative duplicates or experiences).

**Final state means:** tiers purchased 3.00/3, placed active tiles 32.15, usable active cap 10.00, active creatures producing 10.00, creatures owned 52.00, habitat items owned 18.00, styles owned 8.00.

**Day-30 snapshot:** every run in this cell had already completed on or before day 30, so there is no still-collecting day-30 state; completion-time final balances above are the recorded balances.

## 7. Sensitivity analysis — one-factor arms at the diligent reference

365-day horizon; synthetic full base, 8 h/day, collection-first, offline 15%, 10,000 paired seeds per arm. Each arm is a separately validated and hashed effective configuration.

| Sensitivity arm | N | Completed | P10 d | P50 d | ΔP50 vs baseline | P90 d | P95 d | P99 d | By day 30 | Core P50 d | Duplicates mean | Final Dew P50 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Candidate as configured (reference) | 10,000 | 100.0% | 24.04 | 27.13 | +0.00 d | 30.04 | 30.33 | 32.04 | 88.4% | 21.04 | 1196.3 | 2,971 |
| Creature Egg price 650 (approved 650 alternative to evaluate) | 10,000 | 100.0% | 25.04 | 28.17 | +1.04 d | 31.08 | 32.04 | 33.13 | 73.5% | 22.08 | 1196.2 | 2,937 |
| Offline capped at 8 h (legacy anchor, modeling alternative) | 10,000 | 100.0% | 27.04 | 30.29 | +3.17 d | 33.33 | 34.25 | 36.08 | 38.0% | 23.25 | 1195.2 | 2,594 |
| Expansion fees zero (costScale 0) | 10,000 | 100.0% | 23.21 | 26.29 | -0.83 d | 29.17 | 30.08 | 31.25 | 92.7% | 20.21 | 1195.5 | 2,997 |
| Expansion fees ×4 (1400 / 3200 / 6400) | 10,000 | 100.0% | 25.04 | 28.17 | +1.04 d | 31.08 | 32.04 | 33.21 | 74.1% | 22.04 | 1195.8 | 2,903 |
| Expansion fees ×16 (5600 / 12800 / 25600) | 10,000 | 100.0% | 164.13 | 188.04 | +160.92 d | 213.29 | 221.04 | 235.17 | 0.0% | 188.04 | 1197.3 | 1,355 |
| Stardust exchange disabled (duplicates still return Stardust) | 10,000 | 100.0% | 30.08 | 35.29 | +8.17 d | 42.08 | 44.04 | 48.04 | 8.6% | 24.29 | 1744.5 | 2,980 |
| Lucky events deterministic (same expected 100% hourly total, no 3% windfall variance) | 10,000 | 100.0% | 24.04 | 27.08 | -0.04 d | 30.04 | 30.29 | 32.04 | 89.1% | 21.04 | 1197.1 | 2,950 |

Arms are also identifiable in [summary.json](summary.json) under `sensitivities[].arm` with `id`, `label`, `override` and `overrideHash`; the full effective candidate is hashed into each cell `meta.configHash`. Offline 0%/10% and all playtime/strategy variants are already in the main matrix.

## 8. Reproduction, integrity and limits

- Rerun from repository root: `node tools/simulation/run-r03.ts` (Node 26 native TypeScript, no new dependencies). Tests: `npx vitest run tests/r03Simulation.test.ts`. Typecheck: `npx tsc --noEmit -p tsconfig.json`.

- **Invariants checked during the run:** zero Dew conservation failures and zero Stardust conservation failures across all 104 cells × 10,000 runs; every summary reports reached counts explicitly, and censored runs are never counted as completions.

- **Environment:** Node v26.13.1, win32 10.0.26300 x64; total wall time 141.79 s. Generated files are under reports/production/r03-simulation/ only; candidate configs live under tools/simulation/configs/ and are never imported by src/, electron/ or the live content loader.

- **Honest limits:** this is a model, not a running game. Expansion plan/slot rules, pity boundary semantics, offline cap, first-new behavior beyond missing-in-tier selection, lucky-event variance, creative prices, optional-fund behavior and the synthetic wardrobe count are assumptions listed above and should not be quoted as approved values. The actual snapshot currently exposes provisional rewards under legacy status rules; those are reported as present content, not approved sale items (BL-0015). Real-money purchases, tickets without an approved grant schedule, and festival rewards beyond spending trial prices are not modeled. Monte Carlo is reproducible seeded pseudorandom evidence, not proof about a future live build.

