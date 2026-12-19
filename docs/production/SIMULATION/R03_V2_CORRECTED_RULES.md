# R03 v2 — simulation rerun with the corrected Game Bible rules (Continuation 17)

**Evidence only. No live balance value changed. Prices are the isolated trial profile's candidate prices, not approved.**

- Command: `node tools/simulation/run-r03.ts --matrix r03-matrix.v2.json --out reports/production/r03-simulation-v2` (exit 0, 137.7 s, 104 configurations × 10,000 seeds = 1,040,000 runs, zero Dew/Stardust conservation failures). Results digest `b3ba6a61ca8484aaf99b1e7a1bb7790c9d36ec933bbba4b9fef1422bf22004aa`. Raw: `reports/production/r03-simulation-v2/{summary.json,REPORT.md}`.
- Candidate `r03-candidate-v2.0.0` (`tools/simulation/configs/generous-direction.candidate-r03-v2.json`) differs from v1 only in the expansion table: it maps the trial profile's separately bought awake spots (starting entitlement **1**, a completed 3×3 plot supports **3**; slots 2..12 cost 60, 90, 100, 120, 140, 200, 260, 320, 400, 500, 710 = 2,900) onto the engine's three plot packages by exact sums (510 / 780 / 1,610; v1 anchors were 350 / 800 / 1,600). Plot growth still has no separate fee (model assumption; BL-0026). Duplicate Style rewards now convert to Stardust, hatched creatures are never recycled: both already matched the v1 duplicate/Stardust model, which only recycled *unhatched* duplicate eggs.

## Headline (synthetic full base, 60 variants + 162 tiles + 60 styles; collection-first strategy unless noted)

| Pattern | P10 / P50 / P90 (days) | Complete by day 30 |
|---|---|---|
| 8 h/day, offline 15% | 23.3 / **27.0** / 29.3 | **90.3%** (v1: 88.4%) |
| 8 h/day, offline 10% | 25.3 / 29.1 / 32.1 | 59.5% |
| 8 h/day, offline none | 30.3 / 35.0 / 38.3 | 6.6% |
| 8 h/day balanced, offline 15% | 21.0 / **24.2** / 28.0 | **97.7%** |
| 4 h/day balanced, offline 15% | 32.0 / 37.0 / 42.0 | 3.5% |
| 16 h/day balanced, offline 15% | 12.5 / 14.6 / 16.6 | 100% |

Reading: the corrected rules do not move the target. A player who plays about 8 hours a day with the offline allowance reaches full-base collection around day 24 to 27 (earlier than the ~30-day target); lighter play takes proportionally longer, as it should. Actual catalog snapshot rows (52 approved variants, 18 provisional habitat rewards, 8 styles) finish sooner only because the obtainable scope is still incomplete. Open modelling risks are unchanged and tracked in BL-0026 (expansion fees, offline cap, hard-pity boundary).
