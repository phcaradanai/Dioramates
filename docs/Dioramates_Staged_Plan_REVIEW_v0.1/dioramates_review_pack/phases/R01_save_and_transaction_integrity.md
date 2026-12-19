# R01 — Save & Transaction Integrity

**Status:** APPROVED for staged execution by Product Owner master directive, 2026-12-16. Execution status and evidence are recorded in `docs/production/PROGRESS_REGISTER.md`; the scope below remains the approved phase brief.  
**Decision references:** E03,E05,E06,E08,E09,E12; G02,G12,G13  
**Dependencies:** R00 baseline  
**Owner:** TBD after R00

## Scope / intended outcome

Existing save schema, identity, inventory, wallet, atomic/idempotent transactions, migration, backup, crash and clock handling.

## Player-facing quality target

Recovery UX is understandable; no confusing lost progress, silent resets or developer errors.

## Evidence / acceptance criteria

Old-save fixtures, interrupted transactions, duplicate retries, malformed save recovery, backup restoration, identity preservation.

## Non-goals

No destructive migration; no real payments; no duplicate persistence engine without justification.

## Human checkpoint

Human reviews recovery behavior; technical save gate passes.

## Review record

- Actual existing systems / file references: TBD
- Relevant skills and evidence of usage: TBD
- Gaps / risks / blockers: TBD
- Visual target and real-game evidence: TBD
- Technical results and reproducibility: TBD
- Owner / integration status / recovery evidence: TBD
- Human decision: Pending

Use the Product Constitution, approved Decision Register and Quality Gates. This phase outline is a planning reference, not an implementation prompt. Existing verified systems should be reused rather than rewritten.
