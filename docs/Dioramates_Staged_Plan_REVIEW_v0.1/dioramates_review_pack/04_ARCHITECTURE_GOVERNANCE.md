# 04 — Architecture & Agent Governance (E12 approved 2026-12-16)

## Architecture boundaries

Electron, TypeScript, Three.js, Rapier, existing asset pipeline and persistence. No engine change or gratuitous rewrite. Presentation modes share one WorldState. Separate logical time, income, events and offline accounting from frames. Use existing modules before proposing new ones; logical responsibility names are not mandatory folder names.

Stable content and instance IDs, versioned schemas/config, content registry, atomic/idempotent transactions, backed-up migration and recovery, clock handling, bounded history, ownership preservation. Local save cannot be guaranteed tamper-proof; real purchases require trusted verification. Never reset save on migration failure. Existing assets and compatibility first; deprecated content stays owned.

## Workflow and responsibility

Product Owner = ออย; approves art, rules, public releases. Orchestrator coordinates dependencies and ownership; architect reviews contracts; workers implement; validators verify; art reviewer prepares visual evidence; publisher distributes only approved scope. No concurrent uncoordinated changes to save, wallet, WorldState or registry. Use current local main as integration line after audit. Build → Validate → Integrate → Publish → Archive → Clean. Lightweight GitHub Publisher; no destructive cleanup without recovery evidence.

Task record requires owner, scope, non-goals, E/R references, required skills, dependencies, acceptance criteria, test and visual evidence, branch/worktree, integration status and rollback. Load relevant actual skills only; verify tool evidence. Report missing skills as blocked, not falsely used. Reported inventory: 65 skills; 51 techniques (5 validated, 35 trial, 9 studied, 2 rejected); 74 learning videos; 814 passing tests. All need current verification. Trial/studied not production-qualified without validation.

Status vocabulary: in-progress / candidate pending human approval / integrated / preserved-only / rejected / blocked. Use separate technical and human-art gates.

## Document governance

Game Bible as single source of truth after reconciliation with actual repository. Preserve decision history, latest approvals, content registry, balance config, ADRs, roadmap, quality gates and integration register. Avoid duplicate files/contradictory canon; actual paths and existing docs must be located in R00. Approval and execution now proceed under the Product Owner's explicit 2026-12-16 directive; actual reconciliation is recorded in `docs/production/` rather than editing this approved direction in place.
