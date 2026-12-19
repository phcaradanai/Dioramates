# QA — Continuation 05 (2026-12-17)

Verdict: **P1 BL-0016 non-live gacha contract engine landed, independently reviewed and hardened; 28/28 targeted tests + full gate pass. No live gacha, save schema, UI, price or approval behavior changed. BL-0016 remains in progress, not complete; project not release-ready.**

## Delivered

- `src/core/gacha.ts`: pure deterministic versioned reducer/wallet/disclosure. No live module imports it. Policy numbers/catalog remain inputs; candidate JSON is non-live documentation only. Full semantics in R04_GACHA_CONTRACT.md.
- `docs/production/candidates/r04-gacha-trial-v1.json`: clearly marked candidate-not-live; trial return/cost and creature/habitat pity tables pinned by tests; prices, weights and Style pity explicitly unsettled/null. No fabricated production odds.
- `tests/gacha.test.ts`: expanded **25→28 tests**. Coverage includes explicit approved exact entries, missing/provisional/blank registry, onSale/price fail-closed zero-RNG denials, immutable inputs, dew/tickets, JSON reload, bounded newest history500→100, sequence floor from retained history, defensive malformed/null state in draw/exchange/ticket helpers, prototype-chain IDs, theme-scoped vs shared counters, all20/60 boundaries incl epic-at20/40 and legendary priority at60, natural higher resets, first-new within rarity/no cross-rarity upgrade, every duplicate return1/2/4/10/25, every exchange cost10/20/40/100/250 and one-short denial, derived disclosure, candidate alignment.

## Gates

- `npm run typecheck` exit0; `npx vitest run tests/gacha.test.ts` **28 passed** after final fixes.
- `npm run check` exit0 **76 test files / 915 tests passed** (+1 file/+28 from887 baseline); format/schema/Bible/skills/validate gates unchanged and green. No content/economy values, save version, real saves or approvals touched.
- No build/runtime needed for unwired module. Continuation04 artifact ca9a87ea…d29acf and launch evidence remain historical verified for its runtime dist; this round does not claim a new packaged feature or live gacha. No public push.

## Independent review disposition

Read-only `gacha-reviewer` verified canonical rules and found four edge defects in added cached-state hardening/label: raw counters leaking/null state throw at make-next-state; exchange/ticket helpers skipping normalization + unbounded normalized history/sequence reset; prototype-chain ids throwing; off-sale denial mislabeled. Root fixed all before integration: safe counters, normalized helpers, policy-bound history + sequence floor, own-property lookups/safe keys, explicit unavailable for closed/off-sale vs no-approved-rewards. Regressions added and full gate rerun. Reviewer produced no file edits or commits. Non-blocking calibration caveat recorded: this engine renormalizes weights among allowed tiers at due lower pity, whereas R03 simulator rolled natural weights then upgraded; reconcile before using R03 balance figures to adopt engine values.

## Remaining P1 work

Real approved machine catalogs/content schema, additive SaveState version/migration and Player atomic receipts around draw/exchange/reward grant, live UI normal/duplicate/pity/history/disclosure captures, final Human prices/weights/tickets/Style rules/legacy reroll decisions. Next round should wire contract rather than expand another stateless engine.
