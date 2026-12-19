# R05 — Progression & Collection

> **Superseded for capacity, land, tile placement and monster slots (binding Product Owner correction, 2026-12-19).** The completed-plot / purchased-awake-slot / edition-cap model, slot prices and “gates” wording below are historical planning provenance only. Current authority is [Bible 08](../../../../bible/08-economy-rarity-gacha.md#authoritative-world-expansion-tile-ownership-and-monster-capacity), implemented by `src/core/land.ts`, `src/core/capacity.ts` and `GamePlayer`: nine starter land slots; approved content land-expansion tiers purchase empty land only; owned/inventory tiles never count; any empty unlocked valid slot accepts any owned tile regardless of theme/rarity/3×3 completion; atomic same-slot replacement never lowers capacity; removal auto-recalls excess active monsters safely; `maxActiveMonsters = floor(placedTileCount / 9) * 3`. There is no separately purchasable permanent monster-slot requirement.

**Status:** APPROVED for staged execution by Product Owner master directive, 2026-12-16. Execution status and evidence are recorded in `docs/production/PROGRESS_REGISTER.md`; the scope below remains the approved phase brief.  
**Decision references:** E01,E03,E04,E06,E08,E10; G01,G05  
**Dependencies:** R01–R04 contracts  
**Owner:** TBD after R00

## Scope / intended outcome

Tile placement, purchased slots, edition caps, completed plots, inventory, discovery/ownership, layout changes and navigation.

## Player-facing quality target

Readable 3×3 grid, inviting build mode, graceful capacity and inventory feedback, rewarding expansion.

## Evidence / acceptance criteria

9/18/27/36 plot gates, mixed/duplicate tiles, inactive identities, blocked paths, water/obstacles, Demo to EA tests and recordings.

## Non-goals

No free extra creature slots from plots, rarity capacity multiplier or layout edit fees.

## Human checkpoint

Human approves world building experience; capacity and movement pass.

## Review record

- Actual existing systems / file references: TBD
- Relevant skills and evidence of usage: TBD
- Gaps / risks / blockers: TBD
- Visual target and real-game evidence: TBD
- Technical results and reproducibility: TBD
- Owner / integration status / recovery evidence: TBD
- Human decision: Pending

Use the Product Constitution, approved Decision Register and Quality Gates. This phase outline is a planning reference, not an implementation prompt. Existing verified systems should be reused rather than rewritten.
