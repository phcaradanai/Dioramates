# R03 runtime-parity continuation 18 — BL-0026 modelling discrepancies

**Status: evidence only. No balance value was made live; `content/` and `approved/` were not edited; final slot prices, offline efficiency/cap, experience prices and balance remain Human decisions. BL-0026 is not closed by this work.**

- Candidate: `tools/simulation/configs/generous-direction.candidate-r03-v3.json` (`r03-candidate-v3.0.0`, `direction-candidate-not-live`, `modelRules: runtime-parity-c18`).
- Strategies: `tools/simulation/configs/play-strategies.candidate-r03-v2.json` (`r03-strategies-v2.0.0`) adds the provisional optional-experience archetype.
- Matrix: `tools/simulation/configs/r03-matrix.v3.json` (`r03-matrix-v3.0.0-runtime-parity`).
- Evidence: `reports/production/r03-parity-c18/summary.json` (full), `REPORT.md` (generated), `evidence.json` (compact pretty-printed 140,145 bytes; 92,526 canonical JSON bytes).
- Archived `generous-direction.candidate-r03-v1.json` / `v2.json`, `play-strategies.candidate-r03-v1.json` and `r03-matrix.v1.json` / `v2.json` are untouched. Their old engine path (`legacy-v2`, selected when `modelRules` is absent) is retained so their saved evidence can be rerun; v3 is a new candidate, not a silent mutation of them.

## 1. Parity matrix — simulator model versus actual runtime rule

Runtime was read read-only from `src/core/gacha.ts`, `src/core/progressionContract.ts`, `src/core/plots.ts`, `src/core/economy.ts` (`Ledger.offline`), `src/core/trialProfile.ts`, `docs/production/candidates/r06-trial-profile-v1.json` and the relevant parts of `src/world/player.ts`. The r06 trial profile values were re-read after the lead's concurrent runtime edits (journal/album/legacy retirement and the shared earning-capacity change); gacha, progression, offline and celebration numbers were unchanged. The runtime modules are not imported by the simulator; only the new tests import pure runtime modules to compare behaviour.

### 1.1 Expansion fees, awake-slot purchases and plots

- **Runtime rule and evidence.** `r06` `progression`: `edition: ea`, `plotSide: 3`, `slotsPerPlot: 3`, `starterSlots: 1`, `slotPrices: [60,90,100,120,140,200,260,320,400,500,710]` in that order, total 2,900. `Player.nextSlotOffer()` prices entitlement `owned+1` at `slotPrices[owned - starterSlots]`, returns null at the edition active cap 12; `buy('slot:n')` accepts only `n = owned+1` and charges exactly that offer. Each purchase is one entitlement, not a plot package. EA `maxPlots: 4`, `maxTiles: 36`, `activeCap: 12`. `deriveCapacity()` returns `min(min(completedPlots,maxPlots) × slotsPerPlot, totalSlotEntitlements, activeCap)`; `Player.capacity().tiles` is the fixed edition `maxTiles` 36, not unlocked by spending. `findPlots()` counts disjoint 3×3 blocks of placed tiles greedily row-major. The runtime trial levies **no Dew fee for plots**; growing tile copies is how plots complete. Existing runtime proof: `tests/progressionPlayer.test.ts` (starter one usable slot although its plot supports three; separate ordered purchases 60 then 90; owning slots without plots cannot wake more friends).
- **Simulator before (legacy v2).** Three bundled plot packages at 510 / 780 / 1,610 mapped from exact slot-price sums, each unlocking both `purchasedActiveSlots` (6/9/12) and a `tileCapacity` (18/27/36). Tier 1 had to be paid in full (510) before any benefit, whereas the runtime sells slots 2 and 3 for 60 and 90. Tile placement capacity was tied to purchases instead of the fixed EA ceiling.
- **Simulator now (`runtime-slots`).** Same starter 1 entitlement and same 11 ordered prices; one entitlement is bought at a time with the next `slotPrices[k] × costScale` whenever the spendable wallet covers it before pulls. Entitlements may run ahead of plots and never raise the tile ceiling. Tile ceiling is fixed at 36; kept tile instances are placed up to 36; `completedPlots = min(floor(placed/9), 4)`; usable cap comes from the pure `parityCapacity()` mirror of `deriveCapacity()`. Plot growth has no separate fee. `costScale` arms only test final-fee uncertainty (0, ×4, ×16); ×1 is the trial schedule.
- **Evidence/regressions.** `tests/r03Parity.test.ts`: candidate fields equal `buildTrialProgression(loadTrialProfile())`; `parityCapacity` equals `deriveCapacity(rules,'ea',…)` for all placed ceilings {9,18,27,36} × 0..11 purchases; engine seed 1 completes only after buying all 11 entitlements for exactly 2,900 Dew in non-decreasing order; `costScale 0` buys all 11 for 0; `costScale 4` totals 11,600.
- **Remaining model assumption.** Immediate placement into contiguous 3×3 blocks is best-case physical layout; runtime placement/pick-up is manual and must satisfy board/adjacency rules. The trial charges no plot fee; whether final plots have a separate fee remains a product/Human decision, not a hidden simulator assumption.

### 1.2 Offline efficiency, duration cap and rounding

- **Runtime rule and evidence.** `applyTrialIncome()` writes the trial profile's `offlineEfficiency: 0.125` and `offlineCapHours: 168` into a copy of the economy. `Ledger.offline(now, ratePerMinute)` computes `minutes = max(0,(now-lastSeen)/60000)`, `capped = min(minutes, offlineCapHours×60)`, `points = floor(capped × ratePerMinute × offlineEfficiency)`. `reconcileOffline()` credits that once and advances the watermark monotonically. After the lead's concurrent earning-capacity change, desktop `rateNow()` is `world.passiveRatePerMinute()`: awake friends inside the usable cap, in roster order, at `joy 0`/awake (`base 5 Dew/min × rarity multiplier`). The runtime trial rate is therefore 12.5% with a 168 h cap; the approved direction only gives the 10–15% trial range.
- **Simulator before (legacy v2).** Scenario efficiency came from the matrix (0/10%/15%); the configured primary was 15% with `offlineCapHours: null` (uncapped beyond actual absence). Credit was a non-floored hourly float `rate × efficiency × gap` with an optional cap only when overridden (8 h sensitivity).
- **Simulator now.** `parity` mode calls `runtimeOfflinePoints(ratePerHour,gapHours,efficiency,capHours)`: the same `floor(min(gapMinutes, capHours×60) × (ratePerHour/60) × efficiency)` operation as `Ledger.offline`. Candidate v3 keeps 15% as the configured primary upper-range arm and uses the runtime trial cap 168 h; matrix v3 evaluates **10%, 12.5% and 15%** all under 168 h. The expected full roster rate is used (no lucky draw on offline). `runtimeOfflinePoints` is tested directly against a real `Ledger` built from `applyTrialIncome(loadContent(),profile)` across 15 gaps (0.25 h to 720 h) and five rates; exact anchors: 300/h × 16 h × 12.5% = 600; 167 h = 6,262; 168 h = 6,300; 169 h and 720 h stay 6,300; 300/h × 23 h gives 690 (10%), 862 (12.5%, 862.5 floored), 1,035 (15%). Engine tests confirm offline 10% < 12.5% < 15%, 168 h equals uncapped for daily gaps, and the legacy 8 h cap binds.
- **Remaining limits.** Daily aggregate gaps (16 h at 8 h/day, 20 h at 4 h/day) are below 168 h, so the 168 h cap cannot bind in those cells. A single absence longer than 168 h is not a daily pattern; its cap behaviour is proven by the helper/Ledger test, not by a separate multi-day-absence simulation. Runtime floors each absence; the daily loop floors one aggregate gap (difference at most a few whole Dew per day). Online income is still the approved-direction hourly expected abstraction with mean-preserving lucky windfalls: the live `Ledger.tick` may add joy mood and sleep multipliers, which are not modelled; offline reconciliation uses joy 0 and the model's optimal-awake-earner policy (§1.6).

### 1.3 Hard-pity boundary, counters, reset and guarantee priority

- **Runtime rule and evidence (`gacha.ts` `drawGacha`).** Counters store draws since the tracked tier-or-higher. A draw is due for a tracked rarity when `since + 1 >= threshold`. If several are due, the **highest rarity** wins. The reducer then re-weights the ordinary rarity weights **only among tiers at or above the forced floor**; it does not roll the full table and merely raise a low result. After the final rarity is picked, each tracked counter becomes `0` if the pick is at or above that counter's tier, otherwise `min(since+1, threshold)`. `record.guarantee` is the highest forced floor applied, even when the re-weighted roll lands on a higher tier; it is null when no floor was due. Creature policy: one machine counter, `epic:20` (epic-or-higher) and `legendary:60`. Habitat policy: `theme` scope, independent counters per theme pool, `rare:10`, `epic:20`, `legendary:60`. Style has no pity entry. Natural weights are C/U/R/E/L 50/28/15/6/1 for every machine.
- **Simulator before (legacy v2).** It rolled the full natural table first and replaced the result by the forced floor only when the natural roll was lower. At a due creature epic floor that gave legendary probability 1% instead of the runtime's 1/(6+1) = 1/7 ≈ 14.286% conditional reroll; at a due habitat rare floor it gave rare 93%, epic 6%, legendary 1% instead of 68.18% / 27.27% / 4.55%. `pityForced` counted final forced tiers rather than floors applied. Habitat counters were reset on theme switch instead of being kept per theme.
- **Simulator now.** `parity` mode uses `dueGuarantee()` (highest due rank), `weightedPickAtOrAbove()` (reroll restricted to ranks ≥ floor) and `nextPitySince()` (reset/increment identical to the reducer). Habitat counters are stored per theme for the whole run. `pityForced.*` counts guarantee floors applied, matching `record.guarantee` semantics. `rules.pity: 'legacy-natural-then-floor'` is available only as a labelled sensitivity to show the old approximation's effect; v3 defaults to `runtime-guarantee-floor`.
- **Evidence/regressions.** `tests/r03Parity.test.ts` drives the real `drawGacha` with scripted uniforms alongside the simulator helpers: **8,000 creature draws** and **12,000 interleaved habitat draws across two theme pools**. On every draw the selected rarity, `guarantee` value and full counter object agree; both directions of reset are pinned, including highest-due-tier priority when several are due. The archived-rules sensitivity (same v3 parity candidate otherwise) moves reference P50 from 26.13 to 27.04 days, by-day-30 from 94.5% to 90.4% and pull count from 1,421.5 to 1,460.9 mean — the boundary approximation was material.
- **Remaining limit.** Simulator `SimRng` (xoshiro128**) and runtime `Rng` (mulberry32-style) are different streams, so this is rule/distribution parity for matching uniforms, not identical seeded player outcomes across engines. Thresholds 20/60 and 10/20/60 are trial values pending approval.

### 1.4 Duplicate and exchange behaviour

- **Runtime rule and evidence (`gacha.ts`, `Player.gachaDrawNow`, `gachaExchangeEgg`, `gachaExchangeNow`, `exchangeNow`, `grantReward`).** `newFirst` prefers missing approved entries of the rolled rarity; only when that rarity has none missing is the hit a duplicate. Creature and habitat machines are `duplicate: 'keep'`; style is `duplicate: 'recycle'`. A duplicate creature draws a fixed ordinary egg flagged `duplicate:true`; no Stardust is credited at draw. Before hatching, that spare egg may be traded by `gachaExchangeEgg(slot)` for `spareStardust(rarity)` (table 1/2/4/10/25); once hatched it is a creature and `exchange(id)` returns `locked` — **a hatched creature is never recycled**, and first-of-kind eggs cannot be traded. A duplicate habitat reward is an actual owned tile/object instance granted as a spare (`grantReward`) with no Stardust at draw; an unplaced spare owning a twin may be recycled by `exchange(id)` for the same return table; placed tiles and last-of-definition instances are locked. Tile spares are placeable copies; decorative object rewards do not occupy tiles. A duplicate style is converted inside the draw reducer to Stardust immediately and no extra skin instance is granted; skins are shared and permanent, and Stardust exchange refuses an already-owned style. Stardust exchange is a manual choice of any approved reward at the fixed costs 10/20/40/100/250; a creature redemption is granted straight to the roster, a tile redemption is a new tile instance. Runtime evidence: `tests/trialGacha.test.ts` (duplicate eggs stay kept, can be traded pre-hatch, cannot be traded once hatched; style duplicates recycle) and `tests/gacha.test.ts`.
- **Simulator before (legacy v2).** Every creature, habitat and style duplicate was converted to Stardust immediately. For synthetic all-tile habitat it also added a placeable tile copy on each duplicate while crediting Stardust — a double benefit the runtime cannot obtain from one spare (place it **or** recycle it). No starter ticket was modelled.
- **Simulator now.** `duplicates.sparePolicies` makes the player's action explicit:
  - **Creature:** baseline `exchange-pre-hatch` credits Stardust equal to the return table on each duplicate and adds no copy (runtime-feasible by immediately trading the spare egg before hatching). Sensitivity `creature-spares-hatched` instead adds an extra roster copy of that rarity, credits **no** Stardust and never recycles it; roster income counts copies, collection counts unique variants. The trial profile's one free creature starter ticket is consumed before the first awake hour (one new variant, 0 Dew).
  - **Habitat:** baseline `place-first-then-recycle` keeps a duplicate tile instance as a placed copy while fewer than 36 tiles are kept, with no Stardust for that spare; once the board ceiling is reached (or for object duplicates, which never occupy a tile) the unplaced spare is recycled for Stardust. Sensitivity `recycle-immediately` credits every duplicate's Stardust and adds no tile copy. New unique rewards still grant their entry (a tile copy when the reward is a tile) as in the runtime. The chance a duplicate of a rarity is a tile equals tile definitions / all definitions of that rarity in the theme; synthetic fixture is all tiles.
  - **Style:** `automatic-recycle` stays as the runtime reducer behaviour.
  - Run results expose `dustSources.{creatureSparesExchanged,habitatSparesRecycled,styleDuplicates}`, `habitatSparesKeptAsTiles` and `creatureSparesHatched`; `dustEarned` is exactly the sum of sources and conservation is still zero failures.
- **Evidence/regressions.** `tests/r03Parity.test.ts` pins profile duplicate modes and return/exchange tables to the candidate; on synthetic seed 1 baseline run, creature exchanged value = all creature duplicate return value, style recycled value = all style duplicate value, habitat recycled > 0 but strictly less than all habitat duplicate value because 19 duplicate tile copies were kept as placed copies; `dustEarned = sum(sources)` and `dustBalance = dustEarned − dustSpent`. Hatch arm: zero creature exchange dust, hatched count equals all creature duplicates, dust earned only from habitat+style. Immediate-recycle arm: zero kept duplicate tiles and habitat recycled value equals all habitat duplicate value. Stardust redemption policy (highest missing rarity first, creature→habitat→style, earliest incomplete theme, prefer missing tile) remains a labelled simulated-player policy, not an automatic runtime rule; exchange costs and outcomes match the trial table.
- **Remaining limits.** Egg incubation delay (trial 2.5 min), incubator occupancy/slot purchase pressure and the runtime RNG stream are not simulated. Baseline assumes the player trades each spare egg promptly, freeing its incubator slot; the hatch arm assumes spares eventually hatch without slot starvation. Tile spare placement timing is idealised like §1.1. Runtime exchange is manual; the model automates a consistent player policy.

### 1.5 Optional experience spending

- **Runtime rule and evidence (`celebrations.ts`, `Player.celebrateNow`, r06 `celebrations`).** Seven optional hosted celebrations cost 1,500 (picnic), 3,000 (garden party), 5,000 (birthday), 8,000 (blossom walk), 12,000 (lantern evening), 15,000 (stargazing night), 30,000 (grand festival) Dew. `celebrateNow` only spends Dew through the ledger; it grants a journal memory/bond points and presentation effects, **no Dew, Stardust, item or other payout** — a memory and nothing else, repeatable and optional. It requires at least one awake eligible guest, must not already be running, must match the optional hour window for lantern/stargazing, and must be affordable. Ordinary natural events remain free.
- **Simulator before (legacy v2).** Candidate optional items for experiences already used the seven trial prices in the same order. Existing archetypes `balanced` (10% mixed creative+experiences, interleaved) and `experience-first` (30% experiences, interleaved) spent on them; there was no collection-first player who voluntarily reserves a modest slice for experiences, and the runtime cost list was not pinned by simulation tests.
- **Simulator now.** v2 strategies add `collection-experiences-10` (**provisional archetype, not a rule or approval**): ring-fence 10% of every Dew credit into a separate optional fund; buy the next affordable item in the seven-experience menu in order; experiences consume that fund and pay nothing back; the other 90% follows the existing collection-first policy (scheduled slots asap, creature-first pulls, Stardust exchange). Baseline `collection-first` still spends zero on experiences. The candidate's optional-experience prices/order are asserted equal to the r06 profile celebrations; engine seed 1 arm spends only on `experience_*`, `spentCreative = 0`, spend equals purchases × trial prices, conservation holds and the run completes.
- **Evidence/regressions.** `tests/r03Parity.test.ts` pins the price/order equality and provisional labels. Trial runtime constraints (hour windows, busy duration, live guests, bond effect) are not simulated; the model treats the seven prices as an optional consumption menu for a stylised player.

### 1.6 Other runtime income facts observed (not fully modelled)

- Runtime live ticks currently pay awake friends inside the usable cap in roster order, with joy mood and sleep multipliers (`world.ts` → `ledger.tick`). Offline reconciliation uses `Player.passiveRatePerMinute()`: awake earners inside the cap at joy 0/awake. The simulator assumes the player keeps the **highest-multiplier owned copies awake** within the usable cap (achievable with `setActive`, an optimistic player policy) and approximates online income as the approved-direction trial reference (300/h common × rarity multiplier, 75/15/7/3 shares with mean-preserving lucky windfalls). Online joy/sleep variance, garden-visit dew bursts, journal/bond progression and celebration timers are outside this simulation.
- Trial starter ticket `{creature:1}` is modelled in parity mode as one free creature draw before the first hour. Runtime inventory of incubating eggs counts as owned for duplicate/new decisions; the simulation's count-level unique ownership mirrors that for the immediate-exchange policy and adds copies for the hatch policy.

## 2. Executed evidence

### 2.1 Command, digest and scope

From the repository root (Node v26.13.1):

```powershell
node tools/simulation/run-r03.ts --matrix r03-matrix.v3.json --out reports/production/r03-parity-c18
```

Exit 0, **147.77 s**, 36 main cells + 10 sensitivity arms = 46 evaluated configurations × 10,000 deterministic seeds = **460,000 runs**, zero Dew conservation failures and zero Stardust conservation failures. Deterministic results digest (SHA-256 of canonical summaries with wall-clock timing removed):

`d2c4053beba0eaab25630519380029cd09a994e652729a78d435d13076cc7f53`

Candidate canonical SHA-256 `35de2b7304e8217f520691e270dafd89a5d62e83eafa35486a939122f1f8782c` (file `61cb0628a14cce3873fce0ea5c0399d182308cdefc48d590464eb62185d4db58`). Strategies canonical `bb2f7723abced69541723fcbed431eddd5fa8c9fa2dbd26557936ca4b41ec183` (file `010ae8128136fb4bd1899fed842ec9758684bd85c2d838b7e1945b3720204408`). Matrix file `56d881925cd4dbd8a7a2e2b591dea60f4e270476f543c33a0d4b0604b050422c`.

Compact evidence extractor (writes the small derived JSON with command, digest and numbers):

```powershell
node tools/simulation/compact-r03-evidence.ts --summary reports/production/r03-parity-c18/summary.json --out reports/production/r03-parity-c18/evidence.json --matrix r03-matrix.v3.json --outdir reports/production/r03-parity-c18
```

### 2.2 Synthetic full base (60 variants + 162 tiles + synthetic 60 styles + 36 placed tiles + 12 active creatures)

10,000 seeds per row (seed 1..10,000), horizon 365 days, all runs eventually complete; percentages below are share of all runs complete by day 30. **Synthetic rows are a stress benchmark, not live obtainability.**

| Play h/day | Strategy | Offline | P10 d | **P50 d** | P90 d | P95 d | P99 d | **Complete by day 30** | Core P50 d |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 | Collection-first | 10% | 24.29 | **28.17** | 31.21 | 32.17 | 34.04 | **72.2%** | 21.25 |
| 8 | Collection-first | 12.5% (runtime trial) | 23.33 | **27.13** | 30.13 | 31.04 | 32.21 | **86.1%** | 20.33 |
| 8 | Collection-first | 15% (candidate) | 23.04 | **26.13** | 29.04 | 30.04 | 31.13 | **94.5%** | 20.04 |
| 8 | Balanced | 10% | 22.04 | **25.29** | 29.13 | 30.17 | 32.17 | **92.8%** | 23.13 |
| 8 | Balanced | 12.5% | 21.13 | **24.33** | 28.04 | 29.04 | 31.04 | **97.2%** | 22.17 |
| 8 | Balanced | 15% | 20.17 | **23.33** | 27.04 | 28.04 | 29.33 | **99.1%** | 21.21 |
| 8 | Collection-first + experiences 10% (provisional) | 10% | 27.21 | **31.21** | 35.04 | 36.04 | 37.25 | **30.2%** | 24.04 |
| 8 | Collection-first + experiences 10% | 12.5% | 26.17 | **30.13** | 33.25 | 34.25 | 36.04 | **44.2%** | 23.04 |
| 8 | Collection-first + experiences 10% | 15% | 25.21 | **29.04** | 32.13 | 33.04 | 34.29 | **60.7%** | 22.08 |
| 4 | Collection-first | 10% | 39.13 | **45.13** | 50.13 | 51.17 | 54.04 | **0.0%** | 34.17 |
| 4 | Collection-first | 12.5% | 36.17 | **42.04** | 47.04 | 48.04 | 50.04 | **0.1%** | 32.04 |
| 4 | Collection-first | 15% | 34.04 | **39.04** | 43.13 | 44.13 | 47.04 | **0.4%** | 30.04 |
| 4 | Balanced | 10% | 35.13 | **41.08** | 47.04 | 48.17 | 52.04 | **0.4%** | 37.08 |
| 4 | Balanced | 12.5% | 32.17 | **38.04** | 43.08 | 45.04 | 48.04 | **2.1%** | 34.17 |
| 4 | Balanced | 15% | 30.17 | **35.17** | 40.13 | 42.04 | 45.04 | **6.8%** | 32.04 |
| 4 | Collection-first + experiences 10% | 10% | 44.04 | **50.13** | 56.04 | 57.13 | 60.04 | **0.0%** | 38.13 |
| 4 | Collection-first + experiences 10% | 12.5% | 41.04 | **46.17** | 51.17 | 53.04 | 55.17 | **0.0%** | 35.13 |
| 4 | Collection-first + experiences 10% | 15% | 38.04 | **43.08** | 48.04 | 49.08 | 52.04 | **0.0%** | 33.04 |

Reading: under the corrected runtime rules the diligent synthetic reference (8 h/day collection-first) has P50 26.13 days and 94.5% complete by day 30 at the 15% candidate; the visible runtime trial rate 12.5% with the 168 h cap gives P50 27.13 days / 86.1%; 10% gives 28.17 days / 72.2%. Balanced play at the same 8 h/day and 15% gives P50 23.33 days / 99.1%. At 4 h/day even 15% needs P50 39.04 days (0.4% by day 30). These numbers **supersede the archived v2 headline** (old reference P50 27.04 / 90.3% by day 30) because several deviations were corrected at once: runtime pity reroll, separate cheap early slot entitlements, kept-then-recycled habitat spares, offline integer floor/cap and the free starter ticket. Do not subtract archived and new medians as if each change were isolated; the sensitivity arms below show individual effects within v3.

Reference-cell economics (synthetic, 8 h/day, collection-first, 15%): mean pulls 1,421.5, duplicates 1,159.4 (creature 191.3 / habitat 518.6 / style 449.5), Stardust earned 2,531.85 / spent 2,466.16, mean exchanges 9.865, lifetime earned P50 736,459, offline earned mean 170,413 (23.1% of lifetime income). All 11 entitlements are bought (mean by day 30 and final = 11, P50 purchase day 0.25); mean final placed tiles 36, usable cap 12, active creatures 12, owned 60/162/60. Guarantee floors applied on average: creature epic floor 4.82, legendary floor 2.60; habitat rare floor 13.01, epic floor 11.28, legendary floor 4.52. Stardust exchange by machine mean: creature 1.30, habitat 4.61, style 3.95.

Optional-experience archetype at its 8 h/day / 15% cell: P50 29.04 days (+2.92 versus collection-first 26.13), P90 32.13, complete by day 30 60.7% (versus 94.5%), expected experience spend 74,965 Dew over 8.73 purchases mean (picnic 1.76, garden party 1.63, birthday 1.40, blossom 1.12, lantern 1.01, stargazing 1.00, grand festival 0.81 mean purchases), creative spend 0, lifetime earned P50 818,389, final Dew P50 6,688.85. This is the cost of a voluntary 10% memory/festival habit under trial prices; it is a provisional archetype, not an approved sink or price list. Balanced's 10% mixed optional fund spends 88,727 mean on experiences plus 4,014 mean on creative items at that cell and interleaves pulls differently.

### 2.3 Actual catalog snapshot (read-only, not full base and not approval to sell provisional rewards)

Fixture: 52 human-approved native variants + 18 currently eligible habitat rewards (all provisional, legacy eligibility) + 8 acquirable styles; goal does not require capacity. 10,000 seeds per cell.

| Play h/day | Strategy | Offline | P50 d | By day 30 | Capacity milestone reached |
| --- | --- | --- | ---: | ---: | ---: |
| 8 | Collection-first | 10% | 14.21 | 100% | 52.9% |
| 8 | Collection-first | 12.5% | 14.04 | 100% | 52.9% |
| 8 | Collection-first | 15% | 13.21 | 100% | 52.9% |
| 8 | Balanced | 10% / 12.5% / 15% | 10.04 / 9.25 / 9.13 | 100% | 59.0% / 59.2% / 58.6% |
| 8 | Collection-first + experiences 10% | 10% / 12.5% / 15% | 16.08 / 15.21 / 15.04 | 100% | 53.1% / 54.4% / 53.8% |
| 4 | Collection-first | 10% / 12.5% / 15% | 23.08 / 21.17 / 20.04 | 97.1% / 99.8% / 100% | 52.3% / 53.5% / 53.2% |
| 4 | Balanced | 10% / 12.5% / 15% | 16.04 / 15.04 / 14.04 | 99.7% / 99.9% / 100% | 59.5% / 58.2% / 58.7% |
| 4 | Collection-first + experiences 10% | 10% / 12.5% / 15% | 26.04 / 24.04 / 22.13 | 83.1% / 95.1% / 99.2% | 53.0% / 53.3% / 52.9% |

These finish sooner because the obtainable scope is incomplete/provisional; they are not evidence of full-base release readiness or permission to sell provisional rewards (BL-0015).

### 2.4 One-factor sensitivity arms (synthetic full base, 8 h/day, collection-first, offline 15%, same 10,000 paired seeds)

| Arm | P50 d | ΔP50 d | By day 30 | Core P50 d | Mean dust earned / spent | Other measured effect |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| candidate-as-configured (15%, cap 168 h) | 26.125 | — | 94.55% | 20.04 | 2,531.85 / 2,466.16 | baseline |
| offline-cap-uncapped-daily | 26.125 | 0 | 94.55% | 20.04 | identical | daily gaps <168 h, so removing the cap changes nothing here |
| offline-cap-8h-legacy-anchor | 29.25 | +3.125 | 54.81% | 22.21 | 2,529.82 / 2,463.91 | shows the old short cap would materially delay the goal |
| slot-prices-free (costScale 0) | 25.333 | −0.792 | 96.60% | 19.25 | 2,531.20 / 2,464.92 | expansion spend 0 |
| slot-prices-x4 | 27.042 | +0.917 | 89.03% | 20.33 | 2,528.41 / 2,461.64 | expansion spend mean 11,600 |
| slot-prices-x16 | 29.125 | +3.000 | 59.13% | 23.04 | 2,528.65 / 2,461.30 | expansion spend mean 46,400; far less catastrophic than the old bundled v1 ×16 outlier |
| stardust-exchange-off | 34.083 | +7.958 | 14.94% | 23.04 | 3,768.32 / 0 | more pulls/duplicates; exchange materially helps collection |
| creature-spares-hatched (not traded) | 28.292 | +2.167 | 62.93% | 22.17 | 2,125.79 / 2,060.15 | 1,477.1 pulls mean; forgone spare-egg Stardust outweighs extra copies |
| habitat-spares-recycled-immediately | 27.125 | +1.000 | 85.78% | 21.04 | 2,564.68 / 2,497.74 | more dust but fewer kept tile copies; delaying plot growth costs more than dust gains |
| pity-legacy-natural-then-floor | 27.042 | +0.917 | 90.37% | 20.33 | 2,631.39 / 2,565.05 | 1,460.9 pulls; old floor approximation under-rewarded higher tiers at due floors |

## 3. What changed (files in scope)

- **Simulator engine/rules:** `tools/simulation/parity.ts` (new pure helpers), `tools/simulation/engine.ts`, `tools/simulation/types.ts`, `tools/simulation/config.ts`, `tools/simulation/stats.ts`, `tools/simulation/markdown.ts`, `tools/simulation/run-r03.ts` (only percentage formatting in logs). Legacy v1/v2 branch is preserved; `runtime-parity-c18` is opt-in through the new candidate.
- **New non-live configs:** `tools/simulation/configs/generous-direction.candidate-r03-v3.json`, `tools/simulation/configs/play-strategies.candidate-r03-v2.json`, `tools/simulation/configs/r03-matrix.v3.json`.
- **Evidence tooling:** `tools/simulation/compact-r03-evidence.ts`; outputs under `reports/production/r03-parity-c18/` (`summary.json`, `REPORT.md`, `evidence.json`).
- **Tests:** new `tests/r03Parity.test.ts` (17 tests); existing `tests/r03Simulation.test.ts` remains 14/14. No file under `content/`, `approved/`, `src/core/`, `src/desktop/`, `package.json`, `AGENTS.md`, `BACKLOG.md` or `NEXT_ACTION.md` was edited by this work. Nothing committed.

## 4. Verification commands and results

- `node tools/simulation/run-r03.ts --matrix r03-matrix.v3.json --out reports/production/r03-parity-c18` → exit 0, 147.77 s, digest `d2c4053beba0eaab25630519380029cd09a994e652729a78d435d13076cc7f53`, 460,000 runs, zero conservation failures.
- `node tools/simulation/compact-r03-evidence.ts --summary reports/production/r03-parity-c18/summary.json --out reports/production/r03-parity-c18/evidence.json --matrix r03-matrix.v3.json --outdir reports/production/r03-parity-c18` → exit 0, wrote `evidence.json` (140,145 bytes pretty-printed; 92,526 canonical bytes as reported by the tool).
- `npx vitest run tests/r03Simulation.test.ts tests/r03Parity.test.ts` → exit 0, **2 files / 31 tests passed** (14 archived-simulation tests + 17 parity tests). This includes real runtime `drawGacha` cross-checks, `Ledger.offline` checks, `deriveCapacity` matrix, candidate-to-profile pins, dust provenance and optional-experience arm.
- `npx tsc --noEmit -p tsconfig.json` → exit 0, no errors on the current shared tree (after the lead's concurrent runtime edits).
- `npx vitest run tests/r03Simulation.test.ts tests/r03Parity.test.ts tests/trialGacha.test.ts tests/progressionPlayer.test.ts tests/offlineClock.test.ts tests/celebrations.test.ts tests/gacha.test.ts` → exit 0, **7 files / 90 tests passed**: the new/long-standing simulation tests plus the runtime gacha, progression, offline-ledger and celebration suites. Full `npm run check` is left to the lead as instructed.

## 5. Remaining Human/Product decisions and honest gaps

1. **Final slot prices and any plot fee** — runtime trial uses 60..710 per entitlement in order (total 2,900) and no separate plot fee; these are trial values, not approved final balance. Fee uncertainty remains material (×4 P50 27.04, ×16 P50 29.13, free 25.33). The v3 parity candidate no longer pretends these are bundled plot-package fees, but it does not decide them.
2. **Final offline rate and cap** — runtime trial is 12.5% / 168 h; direction range is 10–15%. Evidence gives all three with the 168 h cap: 8 h collection-first P50 28.17 / 27.13 / 26.13 days and by-day-30 72.2% / 86.1% / 94.5%. Whether to keep 168 h, choose no cap, or pick 12.5% or 15% is a Human balance decision; no value was changed live. A single >168 h absence is not simulated as a play pattern, only the accrual rule is verified against the ledger.
3. **Final experience prices/durations and whether to endorse any optional-experience archetype** — trial prices 1,500..30,000 are matched to runtime and remain optional with no profit. The 10% demonstration is provisional evidence of what voluntary spending could do to completion (P50 29.04, by-day-30 60.7% at 8 h/15%), not approval. Creative-duplicate prices remain simulation-only illustrations, not runtime balance.
4. **Pity/duplicate/redemption policy semantics** — hard-pity boundary now matches `drawGacha`; thresholds, whether creature/habitat duplicates remain kept, and a player's actual trading/hatching/recycling and Stardust redemption choices are not final approved balance. The baseline exchange-pre-hatch creature policy and place-first habitat policy are plausible generous-player assumptions; the alternative arms show the range (hatching spares delays by +2.17 d P50; immediate habitat recycle +1.00 d P50). Stardust exchange being a manual choice remains automated by policy in the simulation.
5. **Not modelled / residual risks** — live online tick joy/sleep modifiers and stochastic lucky windfalls as implemented in runtime versus approved-direction hourly reference; runtime RNG stream differences; egg incubation 2.5 min and incubator capacity/pressure; manual tile placement/pick-up effort and best-case contiguous plots; celebration hour/busy/guest constraints and journal bond effects; tickets beyond the single starter creature ticket; provisional-reward eligibility (BL-0015); actual catalogue scope incomplete. Income neutrality and conservation pass; no claim of a running-game soak or release balance approval is made. BL-0026 remains open for final economic approval; deterministic rerun digest and compact evidence above are the hand-off.
