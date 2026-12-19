# R03 / BL-0014 — Seeded simulation executed: evidence and honest findings

Date: 2026-12-16 (Asia/Bangkok) · Workstream C (economy/collection) · Candidate evidence only — **not release approval, not a live balance change, no commit**.

## Status

- **Executed:** `node tools/simulation/run-r03.ts` from repo root, Node v26.13.1, exit 0, **141.79 s**.
- **Coverage:** **104 evaluated configurations × 10,000 seeds = 1,040,000 runs**. Main matrix = 96 cells: 2 fixtures × playtime {2,4,8,16} h/day × strategies {collection-first, balanced, savings-creative, experience-first} × offline {none, 10%, 15%}. All 48 cells on the **SYNTHETIC** full-base fixture have 10,000 seeds; 48 more use the actual catalog snapshot. Sensitivities = 8 separately hashed configurations at synthetic / 8 h/day / collection-first / offline 15%, each 10,000 paired seeds.
- **Tests:** `npx vitest run tests/r03Simulation.test.ts` → **14/14 pass**. Lead independently reported `tsc --noEmit` exit 0 and the same 14/14. Tests pin PRNG words, exact same-seed run equality, different-seed divergence, currency conservation, 10k matrix structure and fixture counts.
- **Evidence:** generated [REPORT.md](../../../reports/production/r03-simulation/REPORT.md), [summary.json](../../../reports/production/r03-simulation/summary.json), [run-console.txt](../../../reports/production/r03-simulation/run-console.txt). All tables, P10/P50/P90/P95/P99, per-component days, expansion milestones, pulls/new/duplicates, pity-forced counters, Stardust exchange, spending mix, final/day-30 balances, offline/lucky shares and sensitivity arms are in those files.
- **No live change:** `content/`, `src/`, `electron/`, `package.json`, approvals and assets untouched. Candidate files are under `tools/simulation/configs/` only. No dependencies added; no artwork/gacha implementation.

## Provenance hashes (from summary.json)

- Candidate **`r03-candidate-v1.0.0`**, status `direction-candidate-not-live`: canonical SHA-256 `3afc481ef9c75f3a2e830148fb688d0f2fbdc02695ad6ef68817b9e813a72e48`.
- Strategies `r03-strategies-v1.0.0`: canonical SHA-256 `686612be1af155d16c83ade02d5e0680ecafceab6478056cc8aac0bb91efeb33` (policy assumptions, not game rules).
- Matrix `r03-matrix-v1.0.0`: file SHA-256 `6402f8cc94a2c668692d9af5093d7f633b643de44c2d8a95ddc6d17c459a1607`.
- Synthetic fixture fingerprint `93aae2a879cc74b2bd7885860bd6b846868ec93cfaf2b03ea43fc215bb5c54fb`; actual fixture fingerprint `35e10171d0ffc081779a55420fed6e0b46b9a3cc430f63103109fb27b9749c20`.
- Deterministic results digest (timing stripped): `9192757870df608f552fdff6cfe587cf4a153e11886849007a1f3f87e6eb49c0`.
- Invariants: **0 Dew conservation failures, 0 Stardust conservation failures**, every main cell 10,000/10,000 completed within the 365-day horizon.

## Fixtures and actual counts

**SYNTHETIC full-base fixture** (clearly labeled synthetic; not playable content): 60 native variants by rarity 21/14/10/8/7; 18 themes × 9 tiles = 162 unique tiles with tier composition 3C/2U/2R/1E/1L; 36 active tiles; 12 active creatures; starter theme 9 tiles already owned. The synthetic style count **60 (15/13/13/10/9)** is an explicit modeling stress assumption, not an approved full-base target, so results also report **core** excluding styles.

**ACTUAL catalog snapshot**, derived read-only from `content/` this run: 60 registered native variants = **52 human-approved** (Curlet 10, Pipkin 9, Puddlim 9, Cinderpuff 8, Nimbus 8, Noctule 8; rarity C/U/R/E/L 18/12/9/7/6) + 8 provisional Grubbin excluded from the paid pool. 18 authored habitat definitions = playable 1 / provisional 1 / planned 16 × 9 logical entries = 162 logical tiles, but **0 reward-bound full theme pools**. Currently eligible legacy rules expose **18 habitat rewards = 9 tile + 9 object rewards, all provisional**, and **8 acquirable styles (7 playable + 1 provisional) of 60 authored**. The actual model treats those 18 rewards as one compatibility pool; this describes current content, **not approval to sell provisional rewards (BL-0015)**.

## Headline synthetic results (primary ≥10k matrix; full collection incl. synthetic wardrobe + 36 placed tiles / 12 active creatures)

| Play h/day | Strategy | Offline | P10 / P50 / P90 / P95 / P99 days | Complete by day 30 | Core P50 days |
|---|---|---|---:|---:|---:|
| 8 | Collection-first | none | 31.04 / 35.13 / 38.29 / 39.29 / 41.25 | 5.6% | 27.08 |
| 8 | Collection-first | 10% | 26.04 / 29.21 / 32.17 / 33.08 / 34.29 | 56.2% | 22.29 |
| 8 | Collection-first | 15% | 24.04 / 27.13 / 30.04 / 30.33 / 32.04 | **88.4%** | 21.04 |
| 8 | Balanced | 15% | 21.04 / 24.25 / 28.04 / 29.04 / 30.33 | **97.8%** | 22.21 |
| 8 | Savings + creative | 15% | 36.25 / 41.29 / 46.04 / 47.04 / 49.04 | 0.1% | 32.04 |
| 8 | Experience-first | 15% | 27.21 / 32.04 / 36.21 / 37.29 / 40.04 | 26.1% | 29.13 |
| 2 | Collection-first | 15% | 47.04 / 54.04 / 59.04 / 60.08 / 63.04 | 0.0% | 41.08 |
| 4 | Collection-first | 15% | 35.17 / 40.17 / 44.17 / 46.04 / 48.04 | 0.1% | 31.13 |
| 16 | Collection-first | 15% | 14.33 / 16.29 / 18.08 / 18.38 / 19.25 | 100.0% | 13.42 |

**Interpretation:** under the documented assumptions, the latest approved trial-value candidate makes around-30-day full synthetic completion observable for diligent 8 h/day players. Collection-first offline 15% has median 27.13 days, P90 30.04, P95 30.33, P99 32.04, and 88.4% complete by day 30. Balanced interleaving is faster in this model (median 24.25, 97.8% by day 30) because it acquires tiles earlier to fill active capacity. Completion is not forced to ≥30 days; faster is accepted. No agent-defined pass threshold is asserted.

**Trial-value sensitivity at 8 h/day, collection-first, offline 15% (each 10k paired seeds):**

| Arm | P50 day (Δ vs baseline) | By day 30 |
|---|---:|---:|
| Candidate as configured | 27.13 (+0.00) | 88.4% |
| Creature Egg 650 alternative | 28.17 (+1.04) | 73.5% |
| Offline capped at 8 h (legacy anchor assumption) | 30.29 (+3.17) | 38.0% |
| Expansion fees zero | 26.29 (−0.83) | 92.7% |
| Expansion fees ×4 | 28.17 (+1.04) | 74.1% |
| Expansion fees ×16 | 188.04 (+160.92) | 0.0% |
| Stardust exchange disabled | 35.29 (+8.17) | 8.6% |
| Lucky events deterministic same mean | 27.08 (−0.04) | 89.1% |

Offline 10% is materially slower than 15% (median 29.21 but only 56.2% by day 30); no offline gives median 35.13 and 5.6%. Savings/creative and experience-first ring-fencing slows collection in exchange for discretionary spending or large kept savings. **Expansion fees are the dominant unapproved assumption:** baseline maps legacy provisional 350/800/1600 onto growth packages; scaling them ×16 delays median completion to 188 days. Therefore the ~30-day finding is conditional on inexpensive expansion fees and the other listed modeling assumptions; Product Owner must decide these alongside trial prices.

## Reference detail — synthetic, 8 h/day, collection-first, offline 15%

- Components P50: creatures 14.21 d; habitat 21.04 d; core (creatures+habitat+capacity) 21.04 d; capacity (36 placed tiles + 12 active creatures) 15.13 d; styles 27.13 d (equals full completion).
- Expansion tiers purchased P50: 0.08 / 0.17 / 1.04 d (largely bought from early income). Expansion is only **0.37%** of mean Dew spent: mean spending creature pulls 155,235; habitat 291,710; style 302,800; expansion 2,750; optional 0. Lifetime earned median 754,304; final Dew balance P10/P50/P90/P95/P99 = 561 / 2,971 / 11,025 / 13,208 / 14,928.
- Pulls mean 1,457.9 total; duplicates mean 1,196.3 (P10/P50/P90 1,026 / 1,194 / 1,372), duplicate rate 82.06%. Rarity duplicates C/U/R/E/L mean 623.3 / 336.1 / 168.0 / 68.5 / 0.4.
- Pity forced mean per run: creature epic+ 4.59, legendary 2.97; habitat rare+ 10.21, epic+ 12.08, legendary 5.45; total 35.31 (only draws where hard threshold supplied a higher tier than natural roll).
- Stardust earned mean 2,662.9, spent mean 2,597.0; exchanges mean 10.39, all legendary under the save-for-highest-missing-rarity policy (creature 1.44 / habitat 5.00 / style 3.95). Disabling exchange raises duplicates mean to 1,744.5 and P50 to 35.29 d.
- Offline earned mean 174,944 Dew; offline share of lifetime income P10/P50/P90 22.5% / 23.1% / 23.7% (aggregate 23.12%). Lucky windfalls mean 6.52 events and 17,398 Dew = 2.30% of lifetime income.
- 1,161 runs still collecting at end of day 30: mean lifetime earned 838,041, wallet/Dew balance 11,173, spent total 826,867, Stardust balance mean 137 (median144), active tiles 36, active cap/active creatures12, owned creatures60, styles owned mean58.3. (Completed-before-day-30 runs show completion-time balances, not invented post-completion income.)

## Actual catalog snapshot — reference and caveats

- 8 h/day collection-first offline 15%: P10/P50/P90/P95/P99 = **11.33 / 14.13 / 16.33 / 17.13 / 18.08 d**, 100% by day 30. Mean pulls 322.6; duplicates 247.7; Stardust earned544.4/spent486.6; exchanges2.16; lifetime earned median186,081; final Dew P50 2,320; offline share aggregate23.25%; mean spending creature135,208 / habitat19,734 / style30,157 / expansion2,750.
- Faster completion here reflects smaller currently obtainable scope (52 creatures, 18 rewards, 8 styles), not approved full-base readiness. All 48 actual cells are in [REPORT.md](../../../reports/production/r03-simulation/REPORT.md). With only 18 rewards including decorative objects, 36 placed tiles +12 active creatures is reached before stopping in only **51.7%** of this actual reference cell; capacity is tracked separately for the actual snapshot, not required for its catalog completion. Do not present this as actual 36-active-tile full-base achievement.

## Modeling assumptions / honest limits (must accompany numbers)

Only approved direction trial values are: 300 Dew/h common reference; rarity multipliers 1.00/1.05/1.10/1.20/1.30; prices 600/420/600; shares75/15/7/3%; weights50/28/15/6/1; creature pity20/60; habitat theme pity10/20/60; duplicate returns1/2/4/10/25; exchange costs10/20/40/100/250; offline10–15% trial range; experience prices1500..30000 as trial examples. **Not approved — simulation modeling assumptions:** mean-preserving stochastic lucky windfall (3% chance/hour pays one extra current hour, expected total100%); offline baseline15% with no extra cap beyond absence; hard-pity minimum-tier guarantee and counter reset semantics; missing-in-rarity-tier-first uniform selection then duplicate; save-for-highest-missing-rarity dust policy; expansion prices/tier mapping/slot-ceiling/auto-placement; every tile-reward draw including tile duplicates may yield a placeable copy while also returning Stardust when duplicate; creative duplicate ladder300/600/1200; strategy ring-fence shares and pull order; synthetic wardrobe count60; actual rewards treated as one compatibility pool. Real money, tickets without approved grant schedule, festival reward payouts are not modeled. Monte Carlo is reproducible seeded evidence, not runtime proof.

## Contract notes (not implemented; for BL-0015..17)

- **BL-0015:** Paid creature pool must stay explicit-approval-only: omit provisional GRU-001..008 even though a family can otherwise fall back. Actual snapshot exposes provisional habitat rewards/style legendary only via legacy status rules; fail-closed production pools would reduce actual obtainable scope until Human approves/replaces them. Simulation never treats availability as approval.
- **BL-0016:** Events needing explicit decisions/tests before implementation: roll rarity first, missing-within-rarity-first, then duplicate (or owner alternative); hard-pity boundaries 20/60 creature, 10/20/60 habitat per theme, legendary priority, higher-tier resets lower counters; style has no trial pity; duplicate returns/exchange in integer Stardust; exchange target priority is player policy, not machine rule; tickets need grant schedule. Trial mechanics here are candidate contract proposals, not approval.
- **BL-0017:** Simulation uses a coarse growth model only: 9 starter placed tiles,1 starter slot; each purchased package unlocks next tile capacity/purchased slots; usable cap=min(purchased slots,3×completed plots); 36 placed tiles/12 active needed for synthetic full-base. This is **not** R05 Demo/EA implementation. Actual 18-reward pools do not supply enough tile copies for36 tiles in all runs; final expansion/tile prices and plot/slot conversion remain Human decisions.

## Files

- Implementation: `tools/simulation/{prng,types,config,fixtures,engine,stats,markdown,run-r03}.ts`, configs/fixtures under `tools/simulation/{configs,fixtures}/`, tests `tests/r03Simulation.test.ts`.
- Generated evidence: `reports/production/r03-simulation/{summary.json,REPORT.md,run-console.txt}`.
- Docs: this report and updated [README.md](README.md). No commit created; lead integrates.
