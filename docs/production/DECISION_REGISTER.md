# Dioramates — Decision Register

Established during R00 on 2026-12-16 by reconciling the Product Owner planning pack under docs/Dioramates_Staged_Plan_REVIEW_v0.1/dioramates_review_pack/, the authoritative master production directive, AGENTS.md and the actual repository. This register records approval and authority only. Technical implementation status lives in PROGRESS_REGISTER.md; unresolved gaps live in BACKLOG.md.

## 1. Authority and precedence

Product Owner: ออย (Oyl). Latest explicit Human decision supersedes conflicting earlier decisions; superseded records are retained, not deleted.

1. Latest explicit Human-approved decision / Product Owner directive
2. Product Constitution (approved 01_PRODUCT_AND_UXUI.md)
3. Approved Game Bible (provisional art/config remains provisional until Human approval)
4. Architecture contracts and ADRs (bible/decisions/)
5. Approved release roadmap R00–R11
6. Task specifications and agent recommendations

The Product Owner master directive dated 2026-12-16 explicitly states that E01–E12 (including all amendments to E09, E11 and E12, Experience First, Visual Appeal/UX-UI priority, Generous Economy, Experience Economy, Content-driven Live Service, Time-for-Money, Agent Governance and Release Roadmap R00–R11) are approved, and that the previous REVIEW ONLY status is superseded by implementation authorization. This directive is the authority that enabled R00 and the slices recorded here. The archive's directory/review version names are historical provenance and do not denote pending approval.

## 2. Approval ledger

| Group | Status after reconciliation | Scope / evidence caveat |
|---|---|---|
| E01–E04 | Approved (top-level per master directive and planning ledger) | Exact original sub-register IDs and clauses were not present in the archive/repository; no IDs invented. BL-0020 tracks recovery from Product Owner source documents. |
| E05 Currency Economy | Approved E05.01–E05.20 (planning ledger) | Direction approved; legacy live config is not the approved Generous Economy candidate implementation (BL-0014). |
| E06 Gacha & Duplicate | Approved revised E06.01–E06.34 (planning ledger) | Complete three-machine/pity/Stardust/etc. implementation is missing (BL-0015/0016). |
| E07 Living World | Approved E07.01–E07.26 (planning ledger) | Base weather/creature runtime exists; full scope not verified complete (BL-0023). |
| E08 Memory & Achievements | Approved E08.01–E08.27 (planning ledger) | Not verified implemented; BL-0023. |
| E09 Long-term Progression | Approved E09.01–E09.66 including monetization/philosophy (planning ledger) | Goals, not implementation proof. |
| E10 New Player | Approved E10.01–E10.24 (planning ledger) | Existing onboarding is verified; detailed clause compliance still to audit. |
| E11 Ecosystem Balance | Approved E11.01–E11.54 including final amendments (planning ledger) | Supersedes older economy targets; candidate numerical trial values not locked. |
| E12 Final Game Bible | Approved E12.01–E12.38 by explicit Product Owner directive | Game Bible remains authority; implementation reconciliation recorded here and in R00 baseline. |
| E12 Experience First | Approved E12.39–E12.50 including Experience First amendment | Visual appeal/UX-I prioritized; save integrity/security non-negotiable. |

Earlier pack wording listed E01–E11 approved in conversation and E12/Experience First pending. That wording is outdated; planning pack banners/statuses were updated on 2026-12-16 while preserving the historical baseline in Git.

## 3. Supersessions and approved direction

- **Authoritative world expansion, tile ownership/placement and monster capacity (binding Product Owner correction, 2026-12-19).** Supersedes every conflicting earlier interpretation of E01/E04 and the R05 plot/purchased-awake-slot/edition-cap model: land expansion tiers (approved `collection.capacities` prices 350/800/1600 preserved) purchase empty unlocked land slots only; nine approved starter land slots are owned and occupied from the start; obtaining tiles (Gacha/rewards/tile offers) fills inventory only; any owned tile may be placed in any empty unlocked valid slot (mixed themes/rarities/arrangements all count equally); replacing a placed tile is one atomic same-slot transaction that returns the old tile to inventory and never lowers capacity or charges land again; removing a tile is allowed and immediately recalls excess active monsters into the collection with all progression/equipment kept, never relocking purchased land; monster capacity is only `maxActiveMonsters = floor(placedTileCount / 9) * 3` over currently placed valid tiles, ignores purchased land/owned or inventory tiles/completed plots/permanent or purchased monster-slot values/edition caps, is dynamic and reversible, and restores automatically when enough tiles are placed again. Legacy saves preserve purchased land and owned assets, ignore obsolete permanently unlocked slot entitlements, return invalid legacy placements to inventory and recall excess awake monsters without deleting anything. See [Bible 08](../../bible/08-economy-rarity-gacha.md#authoritative-world-expansion-tile-ownership-and-monster-capacity), ADR 0076 and BL-0073–BL-0076. Earlier Decision Register bullets and historical registers remain as provenance only where they conflict.
- **Generous Economy supersedes old 30/60/90-day primary targets and old trial income.** Latest approved E11 direction: full-base collection achievable around 30 days for a diligent player opening ≥8 h/day and filling active capacity; faster completion accepted; no minimum completion time, no individual drop-rate reduction based on progress/wealth/purchases, no artificial grind. Target is internal benchmark, not player deadline.
- **E11 candidate trial values (not production-locked):** common income 300 Dewdrops/hour reference (avoid double counting); rarity multipliers 1.00 / 1.05 / 1.10 / 1.20 / 1.30; creature egg 600 (650 alternative may be evaluated), habitat capsule 420, style capsule 600; passive/activity/harmony/lucky shares 75/15/7/3% trial; rarity weights 50/28/15/6/1%; creature epic+/legendary pity 20/60; habitat rare+/epic+/legendary pity 10/20/60 per theme; duplicate returns 1/2/4/10/25 Stardust; exchange costs 10/20/40/100/250; offline 10–15% trial; test with/without offline. Human selects final balance after reproducible simulation; agents must not silently install them as live values.
- **Experience Economy is central for future spending**, but content-heavy festivals/guests/features remain post-launch unless explicitly approved within existing-content release scope. Optional existing-content experiences, festivals, parties, remodeling/decor/creative duplicates/visiting guests/celebrations are long-term; no forced expenses/rent/taxes/neglect penalties/artificial currency destruction; ordinary living-world events stay free; never sell permanent income multipliers or emotional progression.
- **Real money disabled at initial launch.** Internal Mock Commerce is development-only with GM authorization by Product Owner Oyl, isolated dev saves, idempotent grants/audit/refunds; public builds must not expose callable mock/GM grant pathways. Future real payments require trusted verification, security/platform/legal review and explicit Human approval; never trust client payment proof. Paid/indirect real-money random rewards need special review.
- **Experience First** prioritizes visual appeal, UX/UI, creature appeal, cohesion, game feel; technical/API/test/doc completion alone is insufficient for a player-facing feature. Every visible slice requires real-game evidence and Human visual approval remains distinct/pending.
- **Content/art freeze:** preserve Minimalist Geometric 3D Designer Toy identity, existing owner trees and approved references; no new body forms/habitat themes/costume collections before release qualification unless explicitly approved. Existing defective content may be fixed within scope. All current scenes still provisional; 52/60 native variants approved, 8 Grubbin provisional. No art approvals occurred in this cycle.
- **Full-base benchmark direction:** 60 Native Creature Variants, 18 Habitat Themes, 162 unique Habitat Tiles, 36 Active Tiles, 12 Active Creatures, ≥8 h daily game runtime, ~30-day achievable completion. This is long-term full-base benchmark, not requirement to create all 18 themes before Early Access. Actual current catalog: 60 native variants (52 approved/8 provisional), 18 authored theme definitions ×9 logical tiles, only Forest playable/Park provisional/16 planned, 7 registered playable scenes, 8 bound skins. No new art/content was created this cycle.
- **Performance direction:** Low/Medium/High presets, 30/60 caps, unfocused FPS/power modes, constant FPS, free pan/zoom/focus, B01–B07 benchmarks, foreground/unfocused/minimized and FPS-independent income. No fixed hardware budget until measured; optimizations only with acceptable visual quality. Existing measured shortfalls not waived.
- **Architecture preservation:** Electron, TypeScript, Three.js, Rapier, existing asset/pipeline/persistence/update infrastructure; one project/runtime; one logical WorldState across presentation modes; stable IDs; versioned schemas/recoverable migrations/backups/atomic idempotent transactions; never auto-reset saves to resolve migration problems; real saves/owner assets/approved snapshots untouched.
- **Governance:** use existing local main integration line after audit; short-lived task branches/worktrees with declared owner/scope; preserve user changes; no force-push/destructive cleanup/unrecovered work; public release/push requires explicit separate authorization; lightweight publisher only; Human approval never fabricated.
- **Art approval vs technical integration:** This cycle's R07 UI polish is technical candidate pending Human visual approval; R01 save guardian is technical validation, not release approval.

## 4. Current gate/authority separations (end of this cycle)

| Dimension | Status |
|---|---|
| Technical implementation | R00 baseline delivered; R01 first slice and R07 first polish slice implemented; broader phases open |
| Technical validation | 72 files/834 tests pass; R01 real Electron 13/13 checks; R07 real Electron 18/18 checks; build exit0 |
| Visual validation (human) | **Pending** for R00 baseline and R07 screenshots/feel |
| Human Art Approval | **Pending** — all habitats/framing provisional; no approved art snapshots created |
| Product Decision Approval | **Pending** for final balance values, E01–E04 source confirmation, name/package decision, R04/R05 product choices, any scope expansion |
| Public Release Approval | **Not requested / not granted** — release not qualified; no push/publish performed |

## 5. Source documents

- Approved planning archive: docs/Dioramates_Staged_Plan_REVIEW_v0.1/dioramates_review_pack/README.md, 00_APPROVAL_AND_PRECEDENCE.md, 01–06 and phases/R00–R11 (status banners reconciled 2026-12-16).
- Master production directive in the current session (Product Owner explicit approval and R00–R11 authorization).
- AGENTS.md project rules, bible/README.md and ADRs (existing decisions preserved; no ADR required for pure bug fixes/UI token repairs in this slice; R01 save policy should receive an ADR if generalized further).
- Baseline/evidence: docs/production/R00_BASELINE.md, BACKLOG.md, PROGRESS_REGISTER.md, QA/QA_REPORT_2026-12-16.md.


## Continuation 02 addendum — 2026-12-17

- **Authorization unchanged:** E01–E12 approved direction remains; continuation directive02 authorized continuous independent work; Human art, content, final economy and public release approvals remain separate and pending.
- **New technical ADR:** ADR 0045 (accepted technical) durable save v4 receipts/commit-before-success. No artistic or economic standard approved by agent.
- **Workstream C parameters are evidence candidates, not game rules:** r03-candidate-v1.0.0 direction-candidate-not-live and play-strategies are simulation configs; live content/economy.json unchanged. Expansion fee mapping, uncapped offline baseline, lucky/pity/redemption semantics, creative/experience prices and synthetic style count require Human decision (BL-0026).
- **Workstream A visual status:** continuation02 is V3 cohesive candidate; Product Owner review invited; not V4 and not self-approved. No approved/golden/content snapshots changed.
- **R08 measurements:** fresh bounded evidence on hash-identified pre-continuation dist; no optimization, power/VRAM/packaged-exe or release claim.


## Continuation 03 addendum — 2026-12-17

- **ADR 0046 accepted technical:** paid random rewards fail closed unless exact playable + explicit CatalogApproval + capsule saleEnabled + complete weighted pools. This is a safety/trust policy, not art approval. Current Habitat/Style capsules are intentionally unavailable pending Product Owner approval/replacement decisions; no agent approved reward art.
- **Local candidate is not release approval:** unsigned portable artifact may be used locally for review; no public publication, signing, monetization or final balance approval follows. Legacy package/appId/version naming remains open (BL-0019/BL-0025).
- **BL-0013:** gap tolerance250ms and non-punitive rollback notice are reversible UX/technical behavior, no economy value change.


## Continuation 04 addendum — 2026-12-17

- V4 comfort/accessibility changes are reversible candidate UI polish, not visual-standard approval: hiding short-window preset prose preserved deeper help at taller sizes; compact window density remains for260/340; friendly product signature does not change schema/protocol versions.
- Final local unsigned portable hash ca9a87ea…d29acf is a replacement generated candidate built from verified final source/dist; it is not signed, published, release-qualified or a re-approval of art/economy. Old caveated candidate was superseded and not kept as a deliverable.


## Continuation 06 addendum — 2026-12-17

- Additive `SaveState.gacha` keeps JSON version4 because old v4 saves parse without it and older passthrough readers tolerate unknown optional data; no destructive migration. Corrupt optional gacha normalizes separately and can never reject the core save. Combined schema revision with BL-0017 remains pending. Presence of empty gacha state grants no sale, reward, currency or approval.
