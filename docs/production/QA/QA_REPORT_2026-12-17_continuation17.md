# QA report — Continuation 17

Date: 2026-12-17 · Branch `feat/continuation-17` from main `69585150` (recovery ref `refs/recovery/20261217/pre-continuation-17`). Inside the isolated trial profile unless noted; nothing is Human-approved or published.

## Delivered

| Slice | What changed | Evidence |
|---|---|---|
| Bible corrections | Starter entitlement 1; a plot supports 3 spots bought one at a time; Styles shared and permanent, duplicate Style → Stardust; hatched creatures never recycled; first-new within rarity; first egg = Common Curlet; legacy purchases preserved, reversible "let X rest" settle flow | `tests/bibleReconciliation.test.ts` (7), progression/fresh-journey e2e, `docs/production/BIBLE_RECONCILIATION.md` |
| Personalities | Candidate profiles for all seven body forms (talent, summary, traits, likes, quirks, behaviour bias) + two hash-chosen personal favourites per friend; shown on friend cards | `tests/personality.test.ts` (4), `r10-living-e2e` |
| Friendships | Awake friends who stay near each other (rule in content) become companions: Journal line, hearts, bond points, 2 milestones, "Good friends: Pip" on the card; global line cooldown stops big rosters flooding the album | `tests/journal.test.ts` (+3), `r10-living-e2e` |
| Celebrations (BL-0023) | Optional Experience Economy: 7 hostable gatherings (trial prices 1,500..30,000 dew), guests gather in a spread ring, emotes/petals/sparkles, Journal line, bond points, never pays back | `tests/celebrations.test.ts` (6), `r10-living-e2e` (13 checks) |
| R03 rerun | Corrected rules: synthetic full base 8 h/day + offline 15% P50 27.0 d (90.3% by day 30); balanced 24.2 d | `docs/production/SIMULATION/R03_V2_CORRECTED_RULES.md` |
| Trees (BL-0022, ADR 0048) | Reversible `setLighterTreeDisplay` candidate, default off: renderer triangles −70%, same look within animation noise | `reports/production/r11-tree-display/` |

## Independent review

A read-only reviewer agent read `69585150..HEAD`: no blocker. Fixed with tests: celebration world effect now plays only after a durable commit and a rolled-back celebration no longer leaves the next one "busy"; a kept duplicate look no longer pays hidden Stardust and an owned look cannot be bought with Stardust; pair cooldown now lives under a canonical owner; personality lookup is prototype-safe. Not fixed (nits, recorded): unbounded growth of per-pair counters at very large rosters, duplicate achievement ids not rejected by the rule validator, `celebrationUntil` is wall-clock and in-memory, `pickVariantFirstNew` fallback may cross rarity when no approved variant of the rolled rarity exists.

## Gates

`npm run check` exit 0: 88 files / 1021 tests, validate 0 errors, format/schemas/Bible/skills ok; `npm run build` ok; real Electron e2e (isolated profile) journal, events, gacha, progression, fresh-journey and r10-living all exit 0 on the final build. Soak (`r11-living-soak.mjs`): 4 min, 12 friends, celebrations back to back, 59.98 fps mean, heap 123 to 150 MB flat, 0 console errors.

## Honest limits

- Item 8 is partial: accessibility was aria-labels and a contrast calculation, not an axe/screen-reader sweep; soak is minutes, not hours; the benchmark matrix was not rerun.
- Friendships appear in bunches after a gathering ends (40 pairs within ~40 s in the soak); lines are capped but counters are not. A pacing policy is a Human decision.
- All text, prices and rules are agent-written trial candidates (BL-0027..32).
