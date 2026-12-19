# R03 / BL-0026 — runtime-parity Generous Economy seeded simulation (Continuation 18)

Generated 2026-12-17T07:07:46.588Z by `node tools/simulation/run-r03.ts` (Node v26.13.1). Runtime 147.8 s. **Evidence only: no live economy, content, approval or candidate value was made live and none of these numbers is production-locked or Human-approved.**

## 1. What was executed

- **Main matrix:** 36 evaluated configurations = 2 fixtures (SYNTHETIC full base + actual catalog snapshot) × 4/8 h play per day × {collection-first, balanced, collection-experiences-10} × offline {10%, 12.5%, 15%}. Each cell ran **10,000 independent seeds** (1..10000), horizon 365 simulated days.
- **Sensitivity arms:** 10 separately hashed one-factor candidate configurations at the reference cell (synthetic full base, 8 h/day, collection-first, offline 15%), each on the same 10,000 paired seeds.
- **Candidate:** `tools/simulation/configs/generous-direction.candidate-r03-v3.json` — r03-candidate-v3.0.0, status `direction-candidate-not-live`, canonical SHA-256 `35de2b7304e8217f520691e270dafd89a5d62e83eafa35486a939122f1f8782c`, file SHA-256 `61cb0628a14cce3873fce0ea5c0399d182308cdefc48d590464eb62185d4db58`.
- **Strategies:** `tools/simulation/configs/play-strategies.candidate-r03-v2.json` — r03-strategies-v2.0.0, `simulation-policy-assumptions-not-game-rules`, SHA-256 `bb2f7723abced69541723fcbed431eddd5fa8c9fa2dbd26557936ca4b41ec183`.
- **Matrix:** `tools/simulation/configs/r03-matrix.v3.json` — r03-matrix-v3.0.0-runtime-parity, file SHA-256 `56d881925cd4dbd8a7a2e2b591dea60f4e270476f543c33a0d4b0604b050422c`.

**Deterministic results digest:** `d2c4053beba0eaab25630519380029cd09a994e652729a78d435d13076cc7f53` (SHA-256 of canonical result summaries with wall-clock timing removed).

## 2. Runtime-parity rules in this candidate

| Rule | Modelled behaviour (verified against the runtime modules in the parity report) |
| --- | --- |
| Rules profile | runtime-parity-c18 · pity model runtime-guarantee-floor |
| Hard pity | drawGacha order: a due counter forces a re-weighted roll among tiers at or above the highest due floor; a hit at or above a tracked tier resets its counter, otherwise the counter increments (to the threshold). Creature: epic floor 20 / legendary 60 on one machine counter. Habitat: rare 10 / epic 20 / legendary 60 on independent counters per theme. |
| Creature / habitat / style prices & weights | 600 / 420 / 600 Dew; weights 50/28/15/6/1 for each machine |
| Duplicate handling | creature spare: exchange-pre-hatch; habitat spare: place-first-then-recycle; style: automatic-recycle. Returns C/U/R/E/L 1/2/4/10/25; exchange costs 10/20/40/100/250 |
| Expansion / slots | runtime-slots: starter 1 entitlement, prices [60, 90, 100, 120, 140, 200, 260, 320, 400, 500, 710] in order, costScale 1. Tile ceiling 36; plots max 4 × 3 supported slots; edition active cap 12. |
| Offline | scenario arms 10% / 12.5% / 15%; configured cap 168 h; floor(min(gap minutes, cap×60) × ratePerMinute × efficiency) |
| Earning capacity (runtime current tree) | Player.earningIds(): awake creatures in roster order up to the usable awake-slot cap earn; awake friends beyond the cap stay safe but produce nothing. Offline reconciliation uses Player.passiveRatePerMinute(): those earners at joy 0 and awake, base 5 Dew/min × rarity multiplier. Simulated-player policy: keep the highest-multiplier owned copies awake within the usable cap; surplus friends are rested. |
| Optional experience trial prices | Picnic 1500; Garden party 3000; Birthday 5000; Blossom festival 8000; Lantern festival 12000; Stargazing night 15000; Grand festival 30000 |

**Simulated-player policies (not game rules):** RUNTIME-PARITY: one rarity roll per paid pull. drawGacha first applies hard pity (see rules.pity), then picks uniformly among approved missing entries of the rolled rarity when newFirst is true; only when that rarity is complete does the hit become a duplicate. Creature: approved native variants across the pool. Habitat: the simulated player works themes sequentially and draws inside the selected theme; each theme has its own pity counters. Style: one shared pool, new-first within rarity, no pity (no trial pity for style). SIMULATED-PLAYER POLICY (asap): before pulls in an awake hour, buy the next sequential entitlement slotPrices[owned−starterSlots]×costScale whenever the spendable Dew wallet covers it. Entitlements may be bought ahead of completed plots and never raise the tile ceiling; slots are never bought from ring-fenced savings/optional funds. MODEL ASSUMPTION for physical layout: the starter world already has 9 placed tiles forming one completed 3×3 plot. Every kept tile instance is placed immediately until 36 tiles are placed (the EA tile ceiling); completed plots = min(floor(placed/9), 4). Usable awake cap = min(completed plots×3, starter entitlement + slots purchased, EA activeCap 12). Runtime placement is manual and findPlots is greedy row-major; this assumes the player lays tiles so every block of nine is contiguous. Decorative object rewards never occupy a tile.

**Offline note:** runtime Ledger.offline credits floor(min(gap minutes, offlineCapHours×60) × ratePerMinute × efficiency) with the trial profile of 12.5% and a 168 h cap; the offline rate is Player.passiveRatePerMinute() (joy 0, awake earners inside the usable cap). This candidate keeps 15% (upper trial range) as its configured primary and evaluates 10%, 12.5% and 15% in the matrix, each under the 168 h cap. The simulator uses the expected full roster rate for its chosen awake earners. Daily patterns have a 16–20 h gap so the 168 h cap does not bind; it bounds a single absence longer than 168 h. Offline uses no lucky draw.

**Duplicate note:** runtime keeps creature and habitat duplicates and recycles style duplicates automatically. The baseline simulation assumes the player immediately trades spare creature eggs pre-hatch for Stardust and places useful tile spares until the 36-tile ceiling; sensitivity arms hatch creature spares instead or recycle every habitat spare immediately.

**Optional spending note:** Collection-first optional 0% + savings 0% (none, creature-first); Balanced optional 10% + savings 5% (mixed, interleaved); Savings + creative optional 10% + savings 25% (creative, creature-first); Experience-first optional 30% + savings 5% (experiences, interleaved); Collection-first + experiences 10% optional 10% + savings 0% (experiences, creature-first). An optional fund buys the next menu item as soon as it can afford it. Experiences return no Dew, items or Stardust.

## 3. SYNTHETIC full-base results (primary benchmark; not playable content)

**Goal:** all 60 native variants + all 162 unique tiles (9 starter tiles already owned) + the synthetic 60-style wardrobe + 36 placed tiles / 12 active creatures. Completion day is fractional; percentiles cover completed runs.

| Play h/day | Strategy | Offline | N | Completed | P10 d | P50 d | P90 d | P95 d | P99 d | By day 30 | Core P50 d |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 4 | Collection-first | 10% | 10000 | 100.0% | 39.13 | 45.13 | 50.13 | 51.17 | 54.04 | 0.0% | 34.17 |
| 4 | Collection-first | 12.5% | 10000 | 100.0% | 36.17 | 42.04 | 47.04 | 48.04 | 50.04 | 0.1% | 32.04 |
| 4 | Collection-first | 15% | 10000 | 100.0% | 34.04 | 39.04 | 43.13 | 44.13 | 47.04 | 0.4% | 30.04 |
| 4 | Balanced | 10% | 10000 | 100.0% | 35.13 | 41.08 | 47.04 | 48.17 | 52.04 | 0.4% | 37.08 |
| 4 | Balanced | 12.5% | 10000 | 100.0% | 32.17 | 38.04 | 43.08 | 45.04 | 48.04 | 2.1% | 34.17 |
| 4 | Balanced | 15% | 10000 | 100.0% | 30.17 | 35.17 | 40.13 | 42.04 | 45.04 | 6.8% | 32.04 |
| 4 | Collection-first + experiences 10% | 10% | 10000 | 100.0% | 44.04 | 50.13 | 56.04 | 57.13 | 60.04 | 0.0% | 38.13 |
| 4 | Collection-first + experiences 10% | 12.5% | 10000 | 100.0% | 41.04 | 46.17 | 51.17 | 53.04 | 55.17 | 0.0% | 35.13 |
| 4 | Collection-first + experiences 10% | 15% | 10000 | 100.0% | 38.04 | 43.08 | 48.04 | 49.08 | 52.04 | 0.0% | 33.04 |
| 8 | Collection-first | 10% | 10000 | 100.0% | 24.29 | 28.17 | 31.21 | 32.17 | 34.04 | 72.2% | 21.25 |
| 8 | Collection-first | 12.5% | 10000 | 100.0% | 23.33 | 27.13 | 30.13 | 31.04 | 32.21 | 86.1% | 20.33 |
| 8 | Collection-first | 15% | 10000 | 100.0% | 23.04 | 26.13 | 29.04 | 30.04 | 31.13 | 94.5% | 20.04 |
| 8 | Balanced | 10% | 10000 | 100.0% | 22.04 | 25.29 | 29.13 | 30.17 | 32.17 | 92.8% | 23.13 |
| 8 | Balanced | 12.5% | 10000 | 100.0% | 21.13 | 24.33 | 28.04 | 29.04 | 31.04 | 97.2% | 22.17 |
| 8 | Balanced | 15% | 10000 | 100.0% | 20.17 | 23.33 | 27.04 | 28.04 | 29.33 | 99.1% | 21.21 |
| 8 | Collection-first + experiences 10% | 10% | 10000 | 100.0% | 27.21 | 31.21 | 35.04 | 36.04 | 37.25 | 30.2% | 24.04 |
| 8 | Collection-first + experiences 10% | 12.5% | 10000 | 100.0% | 26.17 | 30.13 | 33.25 | 34.25 | 36.04 | 44.2% | 23.04 |
| 8 | Collection-first + experiences 10% | 15% | 10000 | 100.0% | 25.21 | 29.04 | 32.13 | 33.04 | 34.29 | 60.7% | 22.08 |

### 3.1 Economics at the same synthetic cells

| Play h/day | Strategy | Offline | Pulls mean | Duplicates mean | Stardust earned / spent | Exchanges mean | Slot/expansion spend mean | Experience spend mean | Experience purchases mean | Lifetime earned P50 | Offline share of income |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 4 | Collection-first | 10% | 1420.3 | 1158.2 | 2529.0 / 2463.2 | 9.85 | 2,900 | 0 | 0.00 | 737,445 | 33.3% |
| 4 | Collection-first | 12.5% | 1421.1 | 1159.0 | 2530.3 / 2464.8 | 9.86 | 2,900 | 0 | 0.00 | 737,467 | 38.5% |
| 4 | Collection-first | 15% | 1421.6 | 1159.5 | 2532.1 / 2465.8 | 9.86 | 2,900 | 0 | 0.00 | 738,286 | 42.9% |
| 4 | Balanced | 10% | 1573.4 | 1312.6 | 2869.3 / 2797.7 | 11.23 | 2,900 | 88,969 | 10.42 | 985,045 | 33.4% |
| 4 | Balanced | 12.5% | 1571.3 | 1310.5 | 2864.3 / 2794.7 | 11.21 | 2,900 | 88,795 | 10.41 | 983,930 | 38.4% |
| 4 | Balanced | 15% | 1573.3 | 1312.6 | 2869.3 / 2798.0 | 11.23 | 2,900 | 89,147 | 10.45 | 987,133 | 42.9% |
| 4 | Collection-first + experiences 10% | 10% | 1421.6 | 1159.5 | 2531.6 / 2464.1 | 9.86 | 2,900 | 75,058 | 8.74 | 818,144 | 33.3% |
| 4 | Collection-first + experiences 10% | 12.5% | 1421.3 | 1159.1 | 2531.5 / 2464.1 | 9.86 | 2,900 | 75,192 | 8.75 | 818,284 | 38.5% |
| 4 | Collection-first + experiences 10% | 15% | 1419.8 | 1157.6 | 2527.6 / 2461.6 | 9.85 | 2,900 | 75,157 | 8.75 | 819,127 | 42.9% |
| 8 | Collection-first | 10% | 1420.6 | 1158.5 | 2529.4 / 2463.4 | 9.85 | 2,900 | 0 | 0.00 | 734,943 | 16.7% |
| 8 | Collection-first | 12.5% | 1420.1 | 1158.0 | 2527.9 / 2461.6 | 9.85 | 2,900 | 0 | 0.00 | 734,604 | 20.0% |
| 8 | Collection-first | 15% | 1421.5 | 1159.4 | 2531.8 / 2466.2 | 9.87 | 2,900 | 0 | 0.00 | 736,459 | 23.1% |
| 8 | Balanced | 10% | 1572.2 | 1311.5 | 2867.2 / 2795.8 | 11.22 | 2,900 | 88,747 | 10.40 | 982,742 | 16.6% |
| 8 | Balanced | 12.5% | 1575.4 | 1314.6 | 2874.3 / 2803.3 | 11.25 | 2,900 | 89,029 | 10.43 | 986,373 | 20.0% |
| 8 | Balanced | 15% | 1571.7 | 1310.9 | 2865.2 / 2792.8 | 11.20 | 2,900 | 88,727 | 10.40 | 985,348 | 23.1% |
| 8 | Collection-first + experiences 10% | 10% | 1421.0 | 1158.9 | 2531.0 / 2466.0 | 9.87 | 2,900 | 74,728 | 8.70 | 816,403 | 16.7% |
| 8 | Collection-first + experiences 10% | 12.5% | 1420.3 | 1158.1 | 2528.7 / 2463.2 | 9.85 | 2,900 | 74,635 | 8.70 | 816,607 | 20.0% |
| 8 | Collection-first + experiences 10% | 15% | 1421.1 | 1159.0 | 2530.6 / 2464.7 | 9.86 | 2,900 | 74,965 | 8.73 | 818,389 | 23.1% |

## 4. Actual catalog snapshot results (52 approved variants + current eligible rewards; not synthetic availability)

These rows describe present content under parity mechanics only; they are not approval to sell provisional rewards.

| Play h/day | Strategy | Offline | N | Completed | P10 d | P50 d | P90 d | P95 d | P99 d | By day 30 | Core P50 d | Capacity reached |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 4 | Collection-first | 10% | 10000 | 100.0% | 19.08 | 23.08 | 28.04 | 29.04 | 30.17 | 97.1% | 22.04 | 52.3% |
| 4 | Collection-first | 12.5% | 10000 | 100.0% | 18.04 | 21.17 | 26.04 | 27.04 | 28.08 | 99.8% | 20.13 | 53.5% |
| 4 | Collection-first | 15% | 10000 | 100.0% | 17.04 | 20.04 | 24.04 | 25.04 | 26.08 | 100.0% | 19.04 | 53.2% |
| 4 | Balanced | 10% | 10000 | 100.0% | 13.17 | 16.04 | 20.17 | 22.04 | 26.17 | 99.7% | 16.04 | 59.5% |
| 4 | Balanced | 12.5% | 10000 | 100.0% | 12.17 | 15.04 | 19.04 | 20.04 | 24.13 | 99.9% | 15.04 | 58.2% |
| 4 | Balanced | 15% | 10000 | 100.0% | 12.04 | 14.04 | 18.04 | 19.04 | 22.13 | 100.0% | 14.04 | 58.7% |
| 4 | Collection-first + experiences 10% | 10% | 10000 | 100.0% | 21.13 | 26.04 | 31.04 | 32.04 | 34.04 | 83.1% | 24.13 | 52.9% |
| 4 | Collection-first + experiences 10% | 12.5% | 10000 | 100.0% | 20.04 | 24.04 | 28.17 | 29.17 | 31.13 | 95.1% | 22.17 | 53.3% |
| 4 | Collection-first + experiences 10% | 15% | 10000 | 100.0% | 18.17 | 22.13 | 27.04 | 28.04 | 29.13 | 99.2% | 21.04 | 52.9% |
| 8 | Collection-first | 10% | 10000 | 100.0% | 12.04 | 14.21 | 17.17 | 18.04 | 19.08 | 100.0% | 13.29 | 52.9% |
| 8 | Collection-first | 12.5% | 10000 | 100.0% | 11.29 | 14.04 | 16.29 | 17.17 | 18.17 | 100.0% | 13.13 | 52.8% |
| 8 | Collection-first | 15% | 10000 | 100.0% | 11.08 | 13.21 | 16.04 | 16.33 | 17.33 | 100.0% | 12.33 | 52.9% |
| 8 | Balanced | 10% | 10000 | 100.0% | 8.17 | 10.04 | 12.29 | 13.25 | 16.17 | 100.0% | 10.04 | 59.0% |
| 8 | Balanced | 12.5% | 10000 | 100.0% | 8.04 | 9.25 | 12.13 | 13.13 | 15.33 | 100.0% | 9.21 | 59.2% |
| 8 | Balanced | 15% | 10000 | 100.0% | 8.04 | 9.13 | 11.33 | 12.29 | 15.04 | 100.0% | 9.08 | 58.6% |
| 8 | Collection-first + experiences 10% | 10% | 10000 | 100.0% | 13.17 | 16.08 | 19.13 | 20.04 | 21.13 | 100.0% | 15.13 | 53.0% |
| 8 | Collection-first + experiences 10% | 12.5% | 10000 | 100.0% | 13.04 | 15.21 | 18.21 | 19.08 | 20.13 | 100.0% | 14.29 | 54.4% |
| 8 | Collection-first + experiences 10% | 15% | 10000 | 100.0% | 12.21 | 15.04 | 18.04 | 18.25 | 19.29 | 100.0% | 14.04 | 53.8% |

## 5. Sensitivity arms at the reference cell

| Arm id | Arm | Completed | P10 d | P50 d | ΔP50 vs baseline | P90 d | By day 30 | Core P50 d | Duplicates mean | Experience spend mean | Final Dew P50 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| candidate-as-configured | Parity candidate as configured (reference: 15% offline, 168 h cap, trial slot schedule) | 100.0% | 23.04 | 26.13 | +0.00 d | 29.04 | 94.5% | 20.04 | 1159.4 | 0 | 2,886 |
| offline-cap-uncapped-daily | Offline cap removed (null): identical for daily patterns because each gap is <168 h | 100.0% | 23.04 | 26.13 | +0.00 d | 29.04 | 94.5% | 20.04 | 1159.4 | 0 | 2,886 |
| offline-cap-8h-legacy-anchor | Offline capped at 8 h/day (legacy anchor) | 100.0% | 25.29 | 29.25 | +3.13 d | 32.33 | 54.8% | 22.21 | 1158.7 | 0 | 2,561 |
| slot-prices-free | Awake-slot prices zero (costScale 0) | 100.0% | 22.17 | 25.33 | -0.79 d | 28.25 | 96.6% | 19.25 | 1159.3 | 0 | 2,937 |
| slot-prices-x4 | Awake-slot prices x4 (240..2,840 each; total 11,600) | 100.0% | 23.25 | 27.04 | +0.92 d | 30.04 | 89.0% | 20.33 | 1157.8 | 0 | 2,913 |
| slot-prices-x16 | Awake-slot prices x16 (960..11,360 each; total 46,400) | 100.0% | 25.33 | 29.13 | +3.00 d | 32.08 | 59.1% | 23.04 | 1158.4 | 0 | 2,906 |
| stardust-exchange-off | Stardust exchange disabled (duplicates/spares still return Stardust) | 100.0% | 28.33 | 34.08 | +7.96 d | 40.25 | 14.9% | 23.04 | 1691.5 | 0 | 2,968 |
| creature-spares-hatched | Duplicate creature eggs are hatched (extra roster copies, never recycled) instead of traded pre-hatch | 100.0% | 24.25 | 28.29 | +2.17 d | 32.25 | 62.9% | 22.17 | 1213.4 | 0 | 3,019 |
| habitat-spares-recycled-immediately | Every duplicate habitat spare is recycled unplaced for Stardust immediately (no kept duplicate tile copies) | 100.0% | 24.04 | 27.13 | +1.00 d | 30.13 | 85.8% | 21.04 | 1157.0 | 0 | 2,954 |
| pity-legacy-natural-then-floor | Legacy pity approximation (natural full roll then floor) instead of runtime reroll-above-floor | 100.0% | 23.33 | 27.04 | +0.92 d | 29.33 | 90.4% | 20.33 | 1199.2 | 0 | 2,928 |

Arms are identified in [summary.json](summary.json) under `sensitivities[].arm` and `sensitivities[].meta.configHash`; the compact evidence JSON carries the digest and selected numbers.

## 6. Integrity, reproduction and limits

- **Invariants:** zero Dew conservation failures and zero Stardust conservation failures across all 46 cells × 10,000 runs. Censored runs are never counted as completions.

- **Reproduce:** `node tools/simulation/run-r03.ts --matrix r03-matrix.v3.json --out reports/production/r03-parity-c18`; focused tests `npx vitest run tests/r03Simulation.test.ts tests/r03Parity.test.ts`.

- **Honest limits:** this is a seeded model, not a running game. Offline rules (rate basis, efficiency, cap, whole-Dew floor) match Ledger.offline and Player.passiveRatePerMinute; live online ticks may add joy mood and sleep modifiers that the simulation does not model, and its hourly expected income with mean-preserving lucky windfalls is the approved-direction simulation abstraction rather than the runtime tick formula. Runtime Player.earningIds() earns from the first awake friends in roster order up to the usable cap; the model assumes the player keeps the highest-multiplier copies awake. Simulation also ignores egg incubation delay (trial 2.5 min), incubator slot pressure, manual placement/pick-up effort, celebration time-of-day/busy windows and bond/journal effects. Actual-catalog rows use the legacy-eligible provisional rewards fixture; it is not approval. Final slot prices, offline rate/cap, experience prices and balance remain Human decisions.

