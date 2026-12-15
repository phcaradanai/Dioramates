# ADR 0010: Economy as data seams, only passive generation live

Status: accepted
Date: 2026-12-10

## Context

The brief wants a minimal passive point-generation prototype and an architecture ready for egg gacha, rarity,
colour gacha, object variants and tile unlocks, "without the full economy".

## Decision

- `economy.json` holds the currency, rarities (weight, multiplier, colour), passive rules, eggs (cost, hatch time,
  species pool, rarity weights), colour gacha, object variant unlocks and tile unlocks, each with a status.
- `src/core/economy.ts` has a `Ledger` (passive generation scaled by rarity, mood and sleep, with an offline catch-up
  that has an efficiency and a cap) and **pure, seeded roll functions** (`rollRarity`, `rollEgg`, `rollColor`).
- Only the ledger is wired into the desktop window; rolls and unlocks are data plus tests.
- The validator checks the economy's references to creatures, rarities, object variants and tile types.

## Consequences

- The future economy plugs in without touching the runtime: a new egg or unlock is a content edit.
- Odds are inspectable and testable; the Studio has a roll preview.
- Costs and rates are provisional numbers for a human to tune; nothing about balance is approved.
- Rolls fall back gracefully (a rarity with no variant picks any variant), and the validator warns about that gap.
