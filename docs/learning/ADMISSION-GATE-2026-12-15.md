# Skill & tool admission gate — 2026-12-15

Decision record for the skill-discovery task combined with Sakura Retreat and video learning. Full read-only research
reports (local recovery): `research/provided-repos-matrix.md`, `research/additional-candidates.md`,
`research/existing-capability-audit.md`, `research/sakura-architecture.md`. ADRs: 0034 (Sakura), 0035 (owner tree reuse),
0036 (learning + admission).

## Gate criteria

1. Permissive, verifiable licence at a **pinned 40-hex commit**; real maintained source.
2. No paid API/credits, unpinned `npx`/global install, installer run against the project, or unvetted script surface.
3. Executable capability **beyond** Dioramates' already installed/used skills and project tooling.
4. Compatible with Three 0.187 / WebGLRenderer / Rapier 0.21 / Electron 45 / TypeScript 7 / Blender 5.3 and the
   designer-toy WebGL look; no renderer, physics or runtime migration.
5. No conflict with human-only approval, original-IP/no-downloads, owner tree reuse, single runtime, or paid/cloud
   constraints. Scripts must be read in full before execution.
6. New registry source requires owner authorisation; existing source additions/re-pins are documented in the registry.

## Result

| Candidate (upstream @ commit) | Licence | What it really is | Decision | Why / evidence |
|---|---|---|---|---|
| **mapbox/pixelmatch** @ `40558aa7a835ce822771b564c88b644b455627df` v8.0.0 | ISC | Pure-ESM 609-line AA-aware pixel diff library; no SKILL.md | **ADMITTED — vendored tool, not skill** | Read in full; byte-identical `index.js`+LICENSE in `tools/visual/pixelmatch/`; wrapper `tools/visual/pixel-diff.mjs`; `tests/pixelDiff.test.ts` 5/5; selftest 100/4096 changed, identical 0, diff heatmap verified. Adds localized diff evidence existing IoU/RMSE tooling lacks. Metrics only, never approval. |
| **EL4CTEO/blender-skills** @ `ab56338e2c785a959d99fbaf31424e3dbae301fd` v2.0.0 (existing source upgraded from `6a3a46f` v1.4.3) | MIT | 32 Blender skills; new export round-trip QA `blender-interchange-qa` (`check_export.py` + `_bpyx.py`) | **ADMITTED — `blender-interchange-qa` installed/used; 14 incumbents re-vendored** | Read SKILL + both scripts in full. Ran on all 11 Sakura GLBs in clean background Blender: **11/11 pass**, exact tris, dims ≤1.5% tolerance, UVs+materials present. Registry `used`, real use + evidence; routed to technical-artist (live/quality-first/balanced + checksum). Caveat: pin bump changes 14 incumbent EL4 bodies/scripts; not all re-read/re-benchmarked in this task. |
| `img2threejs/img2threejs` @ `fe2b55080d5413cfd7adfa46168e8afca69e493a` v2.0.1 | Apache-2.0 | Image→textured GLB via Tripo + Blender + host-model review; procedural profile | **REJECT for production** | Paid Tripo credits/Jev; `npx --yes img2threejs@latest`; Windows installer unsupported; routing-only release; huge unvetted script surface; generated geometry conflicts ADR 0027/tree policy. Not installed/run. |
| `oh-ashen-one/blender-agent-skills` → `concept-target-visual-gate` @ `e45ebb2b4ef29eace83572f083daff94c10215a1` | MIT | 5 Markdown files only (57-line SKILL + 4 refs) | **REJECT as skill; reference-only ideas** | No executable capability; overlaps installed `threejs-visual-validation`/`gamedev-*`/`environment-composition`; conflicts with human-only approval and publishing (push-hourly, autonomous brief). Its fixed-target/gated-ledger/fresh-review ideas were applied manually using existing project tools, not registered. |
| `ifBars/blender-agent-studio` → `blender-iterative-refinement` @ `3f4fc0a26825806beee455b7831ca56b3b70f045` | MIT | Text-only skill; relies on plugin MCP + Bun/Rust tools | **REJECT — incompatible** | No scripts in folder; tools require absent Bun/MCP/Rust; Blender 5.2-tested; model creation conflicts ADR 0027. |
| `emiliodominguez/threejs-skills` @ `03856a2a49c3b5ad33045117941e9681ce8800e8` → `threejs-model-inspect`, `threejs-model-optimize`, `threejs-scene-doctor` | MIT | Already installed 3 skills; upstream adds only `inspect/assets/viewer.html` | **NO NEW ADOPTION (already installed)** | Effective installed scripts identical upstream; optimize is `npx @gltf-transform/cli` wrapper weaker than pinned `tools/production/assets.mjs`; doctor unchanged; viewer.html blocked by `.html` copier policy and render.mjs pins CDN r186.1. Future narrow policy decision possible; not admitted now. |
| `majidmanzarpour/threejs-game-skills` → `threejs-aaa-vfx-builder`, `threejs-qa-release` @ `def2d5b2525bde4cfc1a4f4be33049f7a09c60c9` | MIT | VFX TS kit (6 modules) / QA inspector script + refs | **REJECT — reference-only** | VFX expects r184 + HDR HalfFloat bloom/depth prepass, unlike our RenderPass+GTAO+OutputPass cozy WebGL; `.ts` outside copier. QA inspector needs uninstalled `@playwright/test`+`pngjs` and absent hooks; project QA/perf/e2e already stronger. |
| `EL4CTEO/blender-skills` → `blender-weather-fx` (exists at old pin) | MIT | Offline Blender GN rain/snow/lightning/wet material scripts | **DEFERRED — not needed** | Real runtime weather is owned by Three.js fields; no offline Blender weather render is needed for H02; adding unused skill is not additive. |
| `nicksonthc/ghibli-threejs` @ `7bf1a5858914d70f9e308df55dc91aa09f608322` | MIT | 32 three.js educational skills with MIT reference recipes (sakura petals, koi, lanterns, water, rock, grass) | **REFERENCE-ONLY (not installed/copied)** | On-theme code recipes, but young repo/derivative r186 patterns; existing petal/floating debris, water, fireflies/lantern, instancing systems already cover the H02 need. Scripts require npm/CDN → not run. No code copied. |
| `scottstts` uninstalled skills @ `9384ecd3073733427b21748eb07d10b288142392` | repo MIT AND GPL-3.0-only; assets mixed | `geometry-quality-kit` pure JS; `sun-sky.mjs` | **DEFERRED to backlog** | Useful offline geometry audit/sun-sky calculator, but licence-gated mixed repo and not required for the admitted changes; do not copy GPL/“no licence observed” assets. |
| `Moh4696/open-3d-skills`, `RobLe3/cc-blender-skill`, `microsoft/playwright-cli`, `BabylonJS/Spector.js` | MIT/Apache-2.0 | Python Playwright QA, cv2/skimage validators, CLI, WebGL inspector | **REFERENCE-ONLY** | Missing Python native deps/global installs/heavy bundle; existing Node/Electron harnesses cover the need. |
| Official helpers: `donmccurdy/glTF-Transform` @ `c5cfdeb`, `KhronosGroup/glTF-Validator` @ `40a561d`, `microsoft/playwright` @ `126d29c` | MIT/Apache-2.0 | Libraries | **DUPLICATES — no action** | Already integrated at pinned versions in `tools/production/assets.mjs`/e2e harness. |
| `wolffe/three.js-skills` @ `ce0611b` | MIT | 30 WebGPU/TSL + Jolt skills | **REJECT — incompatible** | No named priority skill present; WebGPU/TSL/Jolt vs our WebGL/Rapier; reference only. |

## Named priority capabilities — provenance & disposition

All 13 named upstream skills exist; none was fabricated. `threejs-model-inspect` (used), `threejs-model-optimize`
(installed), `threejs-scene-doctor` (installed), `blender-geometry-nodes`, `blender-pbr-materials`, `blender-lighting-lookdev`
(installed) were already present. **Newly admitted:** `blender-interchange-qa`; **paid/rejected:** `img2threejs`;
**prose/reference-only:** `concept-target-visual-gate`, `blender-iterative-refinement`; **incompatible:** `threejs-aaa-vfx-builder`;
**not drop-in/missing deps:** `threejs-qa-release`; **not needed:** `blender-weather-fx`. Details, exact paths and
security notes are in the local research reports above.

## Net registry/tool changes

- `content/skills.json`: **65** skills from 7 sources; `blender-skills` source commit → `ab56338…` v2.0.0; new
  `blender-interchange-qa` status `used` with real use/evidence; 14 incumbent EL4 skills re-vendored and re-hashed
  (`npm run skills:verify` → 65 match); 39 used, 0 validated (no with/without benchmark).
- Routing: `blender-interchange-qa` added to technical-artist allowlist in `.omp/agents/`,
  `.omp/profiles/quality-first/agents/`, `.omp/profiles/balanced/agents/` (+ balanced SHA256SUMS); mirrors synced under
  `.agents/skills/` for changed text skills. No new specialist; autoload lists unchanged.
- New first-party skill: `.agents/skills/continuous-technique-learning/SKILL.md` (project-owned, not in third-party
  registry; follows existing own-skill precedent).
- New vendored library/tool: `tools/visual/pixelmatch/{index.js,LICENSE,README.md}`, `tools/visual/pixel-diff.mjs`,
  `tests/pixelDiff.test.ts`, `reports/tools/pixel-diff-selftest*.json`.
- New evidence tools: `tools/learning/technic-index.mjs`, `tools/evidence/sakura-interchange-qa.mjs`,
  `tools/evidence/sakura-studio.mjs`, `tools/trees/sakura_ornamental.mjs`, `tools/trees/contact-sheet.mjs` (from tree steward).
