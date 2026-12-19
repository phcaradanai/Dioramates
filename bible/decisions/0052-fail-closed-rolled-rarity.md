# ADR 0052: Fail closed on unavailable rolled rarity — no silent color substitution

Status: Accepted (engineering correctness fix; shipping/trial behavior when data is complete is unchanged; candidate unsigned, no balance approval implied)
Date: 2026-12-17

## Context

The canon directive forbids silent rarity substitution. `rollColorStrict` previously filtered approved candidates but, if the already-rolled rarity had no approved variant, fell back to any approved variant of another rarity. Hatching a plain egg (`pickVariantFirstNew`) and the legacy paid colour reroll both relied on that helper. The reroll also spent Dew before asking for the variant. With incomplete approval data this could downgrade/upgrade the species-recognisable rarity without telling the player.

## Decision

- `rollColorStrict(variants, rarity, rng, eligible)` now considers only ids that are both approved and have `variants[id].rarity === rarity`. If none exist it returns `null` and consumes no RNG. It never falls back to provisional art or another rarity.
- Ordinary eggs: `pickVariantFirstNew` still prefers an unmet approved variant of the rolled rarity; otherwise strict roll returns only that rarity. If `null`, `hatchNow` returns `{ok:false,reason:'locked'}` before any roster/egg/ledger mutation. The ready egg stays intact; no creature, bond, journal line or rarity change is fabricated.
- Paid acquisition and hatching agree: `eggAvailable(eggId)` requires every positive-weight species in the egg pool to have an approved variant for every positive-weight rarity that egg can roll (or `common` for the no-positive-weight fallback). If coverage is incomplete, the shop locks that egg, hides its odds/reason as unavailable, and `buy('egg:…')` returns `{ok:false,reason:'locked'}` before any Dew is spent or an egg is added to the incubator.
- Legacy colour reroll: `colorRerollAvailable(species)` requires approved variants for every rarity with positive global roll weight. `buy('color:…')` checks that and affordability before rolling; it obtains a strictly same-rarity approved variant before spending, and denies `locked` with zero charge if none exists. A permitted reroll may still change rarity only through the disclosed weighted rarity roll itself, never by substituting a different rarity for the rolled one.
- The gacha reducer already selects only approved entries whose `rarity` equals the rolled/pity-forced rarity; no change was needed there. `rollColor` remains a legacy non-strict helper for dev/Studio display and explicit legacy tests only; it is not used by Player paid hatch/reroll paths.

## Consequences

- Complete current data behaves as before. Future approval gaps fail visibly and safely (locked) instead of silently changing rarity or charging for unapproved art.
- Regression tests in `tests/rewardEligibility.test.ts` cover direct strict roll RNG/rarity isolation, egg intact/no mutation at missing rolled rarity versus successful hatch when that rarity is approved, reroll locked/no charge/no variant change, and unapproved same-rarity exclusion. Related suite run: 57/57 tests pass.
