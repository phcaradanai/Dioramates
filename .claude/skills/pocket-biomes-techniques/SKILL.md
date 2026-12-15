---
name: pocket-biomes-techniques
description: Use before building or changing any rendering, material, lighting, AO, vegetation, creature animation, water/wind/VFX, behaviour or performance system in Pocket Biomes (the Dioramates folder). Looks up the project's Technique Library so a measured implementation is reused instead of rewritten, and says how to record a new technique with evidence.
---

# Pocket Biomes Technique Library

The library is the project's memory of how things are made well. It is data, not prose:
`content/techniques.json` (schema in `src/core/schema.ts`), browsable in the Studio (**Techniques**
workspace) and mirrored in `bible/11-technique-library.md`. This skill was written for this project;
nothing in it comes from a third-party skill.

## 1. Look first

- Search the Studio's Techniques workspace, or in code `filterTechniques(content.techniques, { query, category, status })`
  from `src/core/techniques.ts`. A query matches title, summary, tags, sources, parameter names and file paths.
- Categories: rounded-geometry, materials-gradients, lighting-shadows-ao, vegetation-placement,
  creature-expression-animation, water-wind-vfx, behavior-environment, performance-optimization.
- Read the whole record: `implementation.files` and `usage` (how to call it), `parameters` (what is adjustable and
  where), `limitations` (when it does not apply), `measured` (what it bought).

## 2. Reuse, do not fork

If a `validated` technique covers the need, call its implementation. If it almost covers it, extend the shared code
and bump the record's `version`. Never paste a second copy next to it. One runtime: the Studio and the desktop window
run the same `PocketWorld`.

## 3. Researching something new

- Outside repositories, skills, datasets and sites are **study material**. Re-implement the idea from scratch against
  this codebase and credit it in `sources` with its real licence and the `use` that is true (`idea-only`, `adapted`,
  `study-only`, `not-reviewed`).
- Third-party skills are installed only through the registry (`content/skills.json`, ADR 0021): pinned, text only,
  scripts read in full before they run. Never install or run any other skill, script or installer. The validator rejects
  `installed: true` in the research log unless the source is in the registry. Do not copy text, code or designs from a
  study source; educational-only or unknown-licence sources are never `adapted`.
- Say how far you read a source in `research` (`read`, `second-hand`, `not-reviewed`). Never describe one you did not read.
- Take qualities from the reference images (`assets/references/`), never characters or designs (AGENTS.md rule 5).

## 4. Recording a technique

1. Add a record as `studied` (read about) or `trial` (implemented, still being judged).
2. Promote to `validated` only when it measurably improved this project: same scene, camera, viewport size and quality
   tier before and after, captured from the real runtime. Fill `implementation`, `evidence` (images in
   `reports/screenshots/`, named `<milestone>-before-<topic>.png` / `<milestone>-after-<topic>.png`), `measured`
   (before, after, method) and `limitations`. The validator refuses `validated` without code, an example, limits and a source.
   A performance claim follows ADR 0019: GPU time from the GPU timer, builds compared by alternating runs
   (`tools/perf-compare.ts`), variants compared in one page, medians with the spread, never a single run against a file from
   another day. Count where the cost is (Studio → Performance → Scene diagnostics) before optimising.
3. A technique that was tried and did not help is recorded as `rejected` with the reason, so nobody retries it blind.
4. Record a bigger decision as an ADR in `bible/decisions/` and name it in `decision`.
5. `npm run format`, then `npm run check` (the Bible chapter regenerates; a stale chapter fails the check).

## 5. Boundaries

- `validated` is an evidence state. Approving a section or a golden asset is a human action in the Studio Review
  workspace; agents create candidates and never approve (AGENTS.md rules 2 and 3).
- Numbers that matter belong in `content/*.json`, not in code (rule 1).
