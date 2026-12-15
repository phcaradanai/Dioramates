# ADR 0036: Incremental video learning, evidence-based skill/tool admission, and the first admitted additions

Status: accepted (workflow and technical controls); art/prototypes remain provisional.
Date: 2026-12-15

## Context

The owner asked to learn continuously from the local `C:\Users\phcar\game-learning\technic` library (48 MP4s), index
what is new by content hash, inspect actual video content rather than filenames, extend the existing Technique Library,
and combine that learning with the earlier skill-discovery/admission task. The project already has: 64 registered
third-party skills from 7 pinned permissive sources (ADR 0021), a validated Technique Library (ADR 0013), a shared
WebGL/Three.js renderer, Rapier physics, Electron, an incremental-style evidence culture, and explicit rules against
paid APIs, unpinned installs, blind script execution, renderer migration and unrelated features.

## Decision

### 1. Incremental video learning is a first-party capability

- `tools/learning/technic-index.mjs` scans any local learning folder recursively without modifying it. For each video
  it records original filename/relative path, SHA-256, bytes, mtime, duration/codec/dimensions/stream counts, a
  filename-routed priority/track (**classification only, never learning**), `contentStatus`
  (`new`/`unchanged`/`modified` by path+hash), `duplicateOf` by hash, and a `learning` block preserved across runs.
- New/changed videos get timestamped frames (uniform samples + ffmpeg scene cuts), labelled contact sheets and local
  audio extraction; embedded subtitles are extracted when present. Unchanged videos reuse cached frames/sheets
  (`--no-extract` rerun proved 48 unchanged / 48 reused / 0 extracted).
- Analysis must record observed timestamps, confirmed vs inferred vs not-verified, and remain honest where
  transcription is blocked. Source MP4s are never committed/moved; heavy frames/audio stay local, index/analysis/
  matrix/backlog and lightweight evidence are published.
- The reusable procedure is a first-party project skill `.agents/skills/continuous-technique-learning/SKILL.md`
  following the existing project-owned skill precedent (`environment-composition`, etc.). It is not faked into the
  third-party registry (the schema requires a pinned external source); it is not counted in the 64/65 third-party
  skills. It works alongside `pocket-biomes-techniques`, `threejs-visual-validation` and `environment-composition`.
- Technique records use the **existing** `content/techniques.json` schema and honest lifecycle `studied → trial →
  validated` (or `rejected`). The mission vocabulary (Discovered/Analyzed/Blocked/Candidate/Implemented/
  Runtime-validated/Human-approved) is mapped explicitly in `reports/learning/technic/technique-matrix.md`; no new
  status value, no fabricated approval. `validated` keeps its existing code+image+decision+measured requirements.

### 2. Admission gate for external skills/tools

Candidates were researched read-only from pinned commits with licence, script and compatibility evidence. Admission
requires: permissive licence; real maintained source at a pinned commit; no paid API/unpinned install/global install/
unvetted installer; executable value beyond installed capabilities; compatibility with Three 0.187/WebGL/
Rapier/Electron and our designer-toy scope; no policy conflict with human-only approval, original IP, tree reuse,
single runtime and no renderer migration.

**Admitted and integrated now**

- **`mapbox/pixelmatch` v8.0.0** (ISC, commit `40558aa7a835ce822771b564c88b644b455627df`) as a vendored pure-ESM
  **library/tool**, not a skill (upstream ships no SKILL.md). `index.js` + LICENSE are byte-identical to the pinned git
  blobs and recorded with SHA-256 in `tools/visual/pixelmatch/README.md`; 609-line source and licence were read in
  full. `tools/visual/pixel-diff.mjs` wraps it with already-installed `sharp`; `tests/pixelDiff.test.ts` (5 tests) and
  selftest reports prove counting/diff heatmap/AA caveat. It adds AA-aware localized diff evidence; metrics are not a
  quality gate or approval.
- **`EL4CTEO/blender-skills` v2.0.0** (MIT, commit `ab56338e2c785a959d99fbaf31424e3dbae301fd`, dated 2026-12-12):
  the existing 7th registered source `blender-skills` was upgraded from v1.4.3 (`6a3a46f`) by re-vendoring all 14
  selected skills at the new pin and adding **`blender-interchange-qa`** to the registry and technical-artist
  allowlist (live + quality-first + balanced, checksum updated). `SKILL.md`, `scripts/check_export.py` (292 lines)
  and `scripts/_bpyx.py` were read in full before running. It was executed through `tools/evidence/sakura-interchange-qa.mjs`
  on all 11 new Sakura prop GLBs in clean background Blender processes: **11/11 pass**, exact triangle counts,
  dimensions within 1.5% of authored bounds, UVs/materials present. Registry status `used` with real use/evidence.
  Trade-off recorded: pin bump changes all 14 incumbent EL4 skill bodies/scripts; their historical uses remain, but
  changed bodies/scripts were not all deep-read again in this task (source inspection note says so).

**Rejected / deferred with reasons** (full matrix: `docs/learning/ADMISSION-GATE-2026-12-15.md`)

- `img2threejs` (Apache-2.0, `fe2b550`): reject for production — paid Tripo credits/Jev, unpinned `npx @latest`
  installer, Windows unsupported, huge unvetted script surface, generated geometry conflicts with ADR 0027/tree
  policy; procedural path offers nothing beyond our existing Three/Blender recipes.
- `concept-target-visual-gate` (MIT, `e45ebb2`): reference-only — 5 Markdown files, no executable capability;
  overlaps existing visual QA; text conflicts with human-only approval/publishing rules. Its useful concepts (fixed
  target, compare at comparable angles, fresh-context reviewer, honest mismatch ledger) were applied manually through
  project tools, not installed as a skill.
- `blender-iterative-refinement` (MIT, `3f4fc0a`): incompatible — text only, relies on Bun/MCP/plugin + optional Rust
  runtime absent here; Blender 5.2-tested; creation workflow conflicts with ADR 0027.
- `threejs-aaa-vfx-builder`, `threejs-qa-release` (MIT, `def2d5b`): reference-only — VFX kit targets r184/HDR bloom
  pipeline unlike our cozy WebGL stack and `.ts` is outside the copier; QA inspector needs uninstalled
  `@playwright/test` + `pngjs` and app hooks we do not have; existing QA/e2e/perf harness covers our needs.
- `threejs-model-inspect` / `threejs-model-optimize` / `threejs-scene-doctor` (emilio, MIT): already installed;
  optimize is an `npx @gltf-transform/cli` wrapper and weaker than our pinned `tools/production/assets.mjs`; doctor is
  unchanged; inspect's upstream `viewer.html` is blocked by current `.html` copy policy and render.mjs needs CDN
  r186.1 — possible future narrow policy decision, not admitted now.
- `blender-weather-fx` (MIT, exists at old pin): not admitted — runtime weather is already owned by Three.js fields;
  no offline Blender weather render is needed for H02.
- `blender-weather-fx`/`blender-interchange-qa` alternatives (`open-3d-skills`, `cc-blender-skill`, `playwright-cli`,
  `Spector.js`, `ghibli-threejs`, `scottstts` extra skills): reference/extension only — missing Python deps/global
  installs/duplicate native packages, or unlicensed/GPL-excluded assets; `ghibli-threejs` MIT recipe files were read
  as reference ideas, no scripts run. `scottstts` geometry-quality-kit/sun-sky were considered clean extensions but
  not needed for the implemented changes; deferred to backlog.

### 3. Local learning combined with external skills for H02

Existing registered tools/skills were used for Sakura (Blender 5.3 headless + `blender-asset-qa` QA sheets,
`blender-interchange-qa` clean-process verification, `tools/production/assets.mjs`/glTF-Transform/glTF-Validator,
Playwright/Electron harnesses, pixelmatch diff). P0 learning outcomes were applied conservatively: layered waterfall
sheet mapped to existing shader + `bamboo_spring` asset; modular kit composition recorded as trial recipe; owner
material `snowCatch` opt-in applied and verified in Studio winter/snow; water shader, instancing, ground bake,
planar-reflection and P1 feedback systems were not recreated or added as unrelated features. Details and measured
values are in `reports/learning/technic/`, `reports/sakura-retreat/` and the integration report.

## Consequences

- Future learning runs are incremental and auditable by hash; no need to re-extract or re-read unchanged videos.
- The registry grows from 64 to **65** skills (one new `blender-interchange-qa`, 14 re-vendored at v2.0.0), all
  hashed and verified; `.agents/skills` mirrors were synchronised for the changed text skills. New first-party skill
  is visible as project-owned, not fake-registered. New vendored library lives under `tools/visual/pixelmatch/`.
- Known caveats: audio narration remains untranscribed (no local ASR/paid API); pin bump changes incumbent EL4
  scripts without a full re-benchmark; pixelmatch counts are evidence only; the video set is third-party study
  material, so no code/assets were copied from it. `reports/tools/pixel-diff-selftest.json` and admission research
  are local/reproducible evidence.

## Related

- ADR 0021 (skills registry), ADR 0013 (research/technique library), ADR 0027/0034/0035; AGENTS.md; `tools/learning/`,
  `.agents/skills/continuous-technique-learning/`, `docs/learning/ADMISSION-GATE-2026-12-15.md`,
  `reports/learning/technic/`, `reports/sakura-retreat/`.
