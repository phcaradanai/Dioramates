# 00 — Approval & Decision Precedence

> **Reconciliation status — 2026-12-16:** The Product Owner's explicit master production directive approves E01–E12 (including Experience First and the E09/E11/E12 amendments) and authorizes staged R00–R11 execution. Rows below updated from pending to approved; the historical fact that the original review archive awaited E12 remains recorded here and in Git history.

## Approval ledger

| Group | Status |
|---|---|
| E01–E04 | Approved in conversation; exact sub-registers require source reconciliation |
| E05 Currency Economy | Approved E05.01–E05.20 |
| E06 Gacha & Duplicate | Approved revised E06.01–E06.34 |
| E07 Living World | Approved E07.01–E07.26 |
| E08 Memory & Achievements | Approved E08.01–E08.27 |
| E09 Long-term Progression | Approved E09.01–E09.66 including monetization and philosophy |
| E10 New Player | Approved E10.01–E10.24 |
| E11 Ecosystem Balance | Approved E11.01–E11.54 including final amendments |
| E12 Final Game Bible | Approved E12.01–E12.38 by explicit Product Owner master directive, 2026-12-16 |
| E12 Experience First | Approved E12.39–E12.50 including Experience First amendment, 2026-12-16; UX/UI priority is explicit |

Approval of a direction does not certify a numerical candidate or code implementation. The latest explicit human-approved decision supersedes conflicting earlier targets. Keep the superseded record, do not silently delete it.

## Known supersessions

- The latest E11 replaces the old E09 30/60/90-day primary targets: base collection should be achievable around 30 days for diligent players with full capacity; faster is acceptable; actual outcome depends on RNG and choices. No minimum time, individual slowdown, or artificial grind. This is a balance target, not a player deadline.
- Candidate income 300 Dewdrops/hour supersedes the earlier trial of 100; 600/650 egg candidates and 420 habitat trial are not locked prices. Expansion costs must be rebalanced with income.
- Experience Economy is central to future spending, but content-heavy festivals/guests remain post-launch unless explicitly approved as part of the existing-content release scope.
- Real money is disabled at initial launch. Mock commerce is internal only. Paid gacha or indirect real-money random rewards require separate platform/legal/security review.
- The Experience First amendment prioritizes visual appeal and UX/UI; save integrity and security remain non-negotiable constraints, not competing aesthetic priorities.

## Precedence proposed in E12

1. Latest explicit Human-approved decision
2. Product Constitution
3. Approved Game Bible
4. Architecture contracts / ADRs
5. Release roadmap
6. Task specifications
7. Agent recommendations

Unresolved conflicts are recorded for Product Owner review. Do not infer an approval or invent canonical details. **Authorization note:** unlike the original review draft, the Product Owner's explicit directive of 2026-12-16 now authorizes audit, documentation updates, implementation, tests, validation and integration of approved scope. It does not authorize public release, real-money commerce, unvalidated artwork approval or destructive operations. The canonical execution ledger is `docs/production/DECISION_REGISTER.md`.
