# Localization Documentation Index

DIORAMATES player-facing text is bilingual: ภาษาไทย (`th-TH`) and English (`en-US`). Both are first-class; adding a
language is a catalogs + locale-configuration task, not gameplay code. Human Thai linguistic review and human visual
acceptance remain separate required approvals — green checks are not approval.

| Document | Use it for |
|---|---|
| [LOCALIZATION_STANDARD.md](LOCALIZATION_STANDARD.md) | Mandatory engineering/authoring rules: architecture, key naming, content metadata + structured refs, ICU-lite syntax, fallback/selection, Thai writing and typography, adding a language/feature, validation, performance, common mistakes, evidence map. |
| [GLOSSARY.md](GLOSSARY.md) | Bilingual (EN→TH) terminology authority + voice/typography/punctuation rules and change log. Read before editing Thai copy. |
| [THAI_REVIEW.md](THAI_REVIEW.md) | Thai editor's scope, per-catalog counts, ICU/parameter handling, self-review findings/fixes, human-review focus items and sign-off boundary. |
| [CONTENT_CATALOGS.md](CONTENT_CATALOGS.md) | Content/domain catalogs + counts, `nameKey`/`descriptionKey` metadata, zod vs validator enforcement, structured view/event fields, captions, dialogue foundation, tests, known limits. |
| [VISUAL_VERIFICATION.md](VISUAL_VERIFICATION.md) | Real Electron Thai + English screenshots/checks, issues found and fixed, Noto vs IBM Plex face evaluation, what was not verified. |
| [PERFORMANCE.md](PERFORMANCE.md) | Engine microbench, real Electron baseline/localized A/B, bundle/font footprint and measurement limits. |
| [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md) | Delivery summary, architecture/deliverables, verification matrix, defect/fix log, human-review boundary, backlog and handoff/commit record. |
| [ADR 0069](../../bible/decisions/0069-localization-architecture.md) | Decision record for the localization architecture + Thai typography (Accepted engineering; human review pending). |

## Rules and commands

- Permanent rule: [AGENTS.md](../../AGENTS.md) → Localization; Definition of Done checklist:
  [Bible 10](../../bible/10-performance-production-standards.md#definition-of-done).
- `npm run i18n:extract` — regenerate `src/i18n/keys.generated.ts` + extracted-keys snapshot after adding/changing keys.
- `npm run i18n:check` — full localization gate (also inside `npm run check`).
- `npm run i18n:report` — refresh coverage JSON/MD under `reports/production/localization/`.
- `node tools/evidence/localization-e2e.mjs` — real Electron Thai/English journey + screenshots (build first).
- `node tools/evidence/localization-font-eval.mjs`, `localization-microbench.mjs`, `localization-perf.mjs` — face
  evaluation, engine microbenchmark, bounded baseline/localized A/B.
- Existing English regression: `node tools/evidence/r07b-experience.mjs`.

Evidence index: [reports/production/localization/](../../reports/production/localization/) (`result.json`, `coverage.*`,
`microbench.json`, `performance.json`, `screenshots/`, `font-evaluation/`).
