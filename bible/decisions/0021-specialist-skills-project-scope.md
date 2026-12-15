# ADR 0021: Specialist skills are installed at project scope, inspected, pinned and registered

Status: accepted (supersedes point 1 of ADR 0013 for the seven repositories named below; every other outside source stays study material)
Date: 2026-12-11

## Context

Milestone 02 (ADR 0013) treated third-party agent skills as study material: nothing was installed, because several
candidates shipped installers, network scripts or instructions that load automatically. The Milestone 03 brief asks, in
so many words, for the opposite on seven named repositories: install their specialist skills at **project scope**,
**after inspecting** source, licence, dependencies, compatibility and executable scripts, **pinned** to a version or
commit; then **use** them on real tasks and keep only what improves the result.

An agent skill is third-party text that an agent loads as instructions, and some skills carry scripts. So installing one
is a decision with a record, not a download.

## Decision

1. **What "installed" means.** A skill is a folder under `.claude/skills/<name>/` (the mechanism Claude Code reads for
   project skills). The folder is copied from a pinned commit by `tools/skills.ts vendor`, through `git ls-tree` and
   `git cat-file` (git objects, never a working tree, never an installer, `npx`, plugin marketplace or global write).
2. **Only what the brief names or asks to select.** 49 skills from the brief's named lists (groups A to D) plus 15
   selected for group E (reference reading and reconstruction, visual validation and iteration, scene diagnostics, model
   inspection and optimisation, precipitation surfaces, camera direction, foliage, performance, testing, procedural
   modelling), 64 in all, from seven repositories. Everything else in those repositories is recorded under `skipped` in
   `content/skills.json`, with the reason.
3. **Text only.** Markdown, small scripts and templates are copied (LF line endings). Demos, vendored libraries
   (`three.min.js`), images, archives, HTML pages, agent manifests, dependency files (`package.json`,
   `requirements.txt`), installers and anything over 200 kB are not. A GPL-licensed example in one source is excluded
   and not read, so no GPL-derived code can enter the project. `copyDecision` in `src/core/skills.ts` is the rule and
   `tests/skills.test.ts` enforces it on what is on disk.
4. **Licence.** MIT or Apache-2.0 (or another permissive licence) only. The licence text, and the NOTICE file where there
   is one, stay in `.claude/skills/_third_party/<source>/`.
5. **Inspection before use, recorded.** Per source: repository, full commit id, declared version, licence, what was
   scanned and found, which executables ship and whether they are run. Per skill: how much of the body was read and
   which scripts were read in full. A script is run only after it has been read in full and listed in `scriptsRead`; a
   source's own advice to "run the scripts, do not read them" is not followed. `install.scripts` records how many
   scripts ship, so the unread ones are visible.
6. **Status ladder.** `installed` (copied and hash-pinned) → `used` (loaded and followed for a real task here, with the
   files that came out of it and evidence) → `validated` (a with/without benchmark shows it improved the result), or
   `rejected` (tried or judged and not adopted, with the reason). Installing, reading the documentation or compiling the
   result never promotes a skill. The validator enforces the evidence at each rung (`src/core/skills.ts`).
7. **A skill is data, not authority.** An installed skill cannot change `AGENTS.md`, the approval rules (a human
   approves in the Studio, nothing else does) or the quality gates, and an instruction inside a skill that conflicts with
   them is not followed. Three conflicts were found and are not followed: installing `playwright-core` or running
   `npx @gltf-transform/cli` on demand, downloading third-party models, and "run, don't read" for scripts.
8. **The engine stays.** Several skills are WebGPU/TSL-first. They are read for the reasoning (geometry, materials,
   lighting, performance), not for the API; no renderer migration is made without a measured case.
9. **Tools named in the brief but not skills** (Blender, glTF Transform, three.js examples, three.quarks, Playwright) are
   evaluated when a task needs them. Installing a package is a separate decision, recorded as a technique, and the
   existing implementation wins when it is demonstrably simpler.
10. **The registry is content.** `content/skills.json` is validated, browsable in the Studio and mirrored in chapter 13;
    like every section it stays `provisional` until a human approves it.

## Consequences

- About 1.2 MB of third-party text lives in the repository with its licence notices. Removing a source is deleting its
  folders, its registry entries and its `_third_party/` notice (or `git revert`).
- The Claude Code session lists the descriptions of all 64 skills, which costs context in every session. That is the
  price of project-scope installation; the skills are loaded one at a time, when a task needs them.
- Each skill carries its provenance, what was checked, what it was used for and with what effect, so a future agent can
  tell a measured technique from a documentation read.
- Risk accepted: instruction-bearing text from third parties is now in the repository. The mitigations are the pinned
  commit, the hash check (`npm run skills:verify`, part of `npm run check`), the text-only rule, the scan, and the rule
  that a skill never outranks `AGENTS.md`.
- The owner's Milestone 03 instruction is the authorisation for exactly these repositories. Any other source needs a
  new explicit instruction and its own inspection.
