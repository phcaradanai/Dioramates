# Continuous technique learning — `game-learning/technic` runbook

Status: **provisional knowledge runs — 2026-12-15 (48 sources) + 2026-12-16 incremental run (26 new, 74/74 now annotated)**. Owner approval: none implied.
Workflow skill: `.agents/skills/continuous-technique-learning/SKILL.md`. ADR: [0036](../../../bible/decisions/0036-continuous-video-learning-and-admission-gate.md). The original R&D branch also created an ADR numbered 0041 there; that document is preserved only in the archived research bundle and is not an active main ADR (current main ADR 0041 is Coral Lagoon).
Deliverables: [video-index.json](video-index.json) · [ANALYSIS.md](ANALYSIS.md) · [technique-matrix.md](technique-matrix.md) · [BACKLOG.md](BACKLOG.md) · workstream umbrella [docs/techniques/README.md](../../../docs/techniques/README.md).

## Current inventory (after 2026-12-16 run)

| | |
|---|---|
| Source directory | `C:\Users\phcar\game-learning\technic` (read-only; never modified/moved) |
| Files | **74 MP4**, 0 subdirectories, **681,075,783 bytes (0.634 GiB)**; 1 separate source inventory markdown not indexed as video |
| Run 1 (2026-12-15) | 48 new, 48 SHA-256, 0 duplicates; 692 keyframes/48 labelled sheets/48 audio tracks; P0/P1 by lead, P2/P3 by dedicated analyst; 3 trial+2 studied records |
| Run 2 (2026-12-16, incremental) | **48 unchanged/reused** (ids V01–V48 and learning blocks preserved), **26 new extracted V49–V74**, 0 modified, 0 duplicates by hash. +398 keyframes, +26 sheets, +26 audio tracks → **1,090 keyframes / 74 sheets / 74 audio tracks** cumulative. Source-id stability added to the extractor. |
| Streams / transcription | 74/74 have audio; **0 embedded subtitle streams**; no authorised local ASR/cloud, so **transcription BLOCKED**; audio retained locally only. No narration or heard-sound claims. |
| Content-corrected priority (all 74) | P0 11 · P1 19 · P2 10 · P3 33 · P4 1. Auto filename routing is provisional only; V50 auto P3/unclassified→P1 from viewing, V38 etc prior corrections remain in old matrix. |
| Learning states | analyzed 31 · analyzed-archive 34 · analyzed-archive-noise 9 · new-not-studied 0 |
| New inspection | Lead: V52,V54,V58,V61,V62,V70 contact sheets + key full frames. `p1-analyst`: V50,V51,V55,V57,V64,V65,V67,V72 (8 sheets+123 frames). `p2-analyst`: V49,V53,V56,V59,V63,V66,V69,V71 (8 sheets+107 frames). `p3-analyst`: V60,V68,V73,V74 (4 sheets+48 frames). Exact inspected frame files listed in the new analysis reports. |
| Registry on the archived R&D branch after run 2 | **40 techniques / 20 research sources / 5 validated (none new)**. Research classification: isolated experimental trial `procedural-caustic-light-network`; `shadow-proxy-silhouette-bodies`, `canopy-modulated-sun-shafts` studied; `grass-horizon-occlusion-culling`, `crown-lobe-foliage-cloud` rejected. Existing `shared-wind-field` source extended with V70. |
| **Final active main registry after cleanup** | **51 techniques / 20 research sources / 5 validated (unchanged)** — 35 trial (none added by R&D), 9 studied (R&D added the two studied records plus `procedural-caustic-light-network` as archived-only research metadata), 2 rejected. No R&D experimental implementation is in main; no new validated or human approval. |

Local evidence root: `C:\Users\phcar\Dioramates-recovery\20261215-1600-video-learning\` (`V01…V74/contact-sheet.jpg`, `frames/`, `frames.json`, audio). Work directory for the second run's extra scripts/prototype captures/raw discarded runs: `C:\Users\phcar\Dioramates-recovery\20261216-0030-technique-rnd\`. Raw valid benchmark JSON and own-render evidence are also committed under `docs/techniques/experiments/` and `docs/techniques/evidence/`. Third-party frames/audio stay local-only per publishing policy. Raw MP4s are never copied into the repo.

## Incremental workflow

```powershell
# From the task worktree root. FFmpeg default local path or pass --ffmpeg / FFMPEG_EXE.
node tools/learning/technic-index.mjs ^
  --source "C:\Users\phcar\game-learning\technic" ^
  --work "C:\Users\phcar\Dioramates-recovery\20261215-1600-video-learning" ^
  --out "reports/learning/technic/video-index.json" --frames=12
```

- Use the **same `--work`** to reuse cached sheets/frames and skip extraction for unchanged files. `--no-extract` refreshes hash/metadata only; `--force` re-extracts; `--frames=N` N4–24.
- **Stable ids (added 2026-12-16):** an existing relative path keeps its prior `Vxx` id even when newly added filenames sort ahead; new paths get the next unused numeric id. Prior ids are never renumbered, so evidence paths/reports keep meaning. `meta.previousRuns` keeps earlier learning-run records; `meta.idPolicy` states the rule.
- `contentStatus`: `new` / `unchanged` (path+size+SHA-256) / `modified` (new hash, `previousSha256`). `duplicateOf` marks content-hash duplicates. `learning` and `analysis` are preserved for unchanged items; new items start `new-not-studied`. Filename routing is not learning.
- After viewing new/modified items, annotate their `learning` blocks (status, report path, one-liner, techniqueIds/backlogRefs, content categories, noise flag/note, blocked transcription, local evidence). Then update this runbook, ANALYSIS, matrix, BACKLOG and `docs/techniques/` index/status.

## Run 2 summary (2026-12-16)

- Verification: second run with stable-id tool logged `74 videos; new 26, modified 0, unchanged 48, duplicates 0; extracted 26, reused 48`. Old ids V01–V48 counts/status intact. New ids assigned V49–V74 alphabetically in first-seen order. (The first naive re-run of the unpatched tool would have renumbered existing items because new names sort earlier; the patch was made before the valid run, and the old index is backed up in recovery.)
- Analysis: [P0/P1 rendering-water](../../../docs/techniques/analyses/2026-12-16-p0-p1-rendering-water.md) lead; [P1 art-colour-lighting](../../../docs/techniques/analyses/2026-12-16-p1-art-color-lighting.md); [P2 VFX-weather](../../../docs/techniques/analyses/2026-12-16-p2-vfx-weather.md); [P3/P4 collection-camera](../../../docs/techniques/analyses/2026-12-16-p3-p4-collection-camera.md). Matrix/backlog appended below with corrected content dispositions.
- Registry/tooling: the R&D run produced metadata for 5 new IDs (on its branch: 1 experimental trial, 2 studied, 2 rejected; no new validated), extended the existing local-library research record, and added stable Vxx IDs to `tools/learning/technic-index.mjs` plus a fifth `threejs-visual-validation` use record. **Final main integration:** the stable-ID tool, 74-source index/analyses, the two `studied` records and two `rejected` records are integrated; the caustic prototype is recorded on main as `studied` archived-research metadata only. Its branch-only `trial` implementation and the branch skill-use delta remain in the external archive; active main skill registry was not changed by R&D.
- Prototype: only V58 caustic idea; [experiment report](../../../docs/techniques/experiments/2026-12-16-procedural-caustic-light-network.md) includes solo/world measurements, ROI numbers and caveats and is preserved on main as archival research knowledge. The implementation was trial-only on the original branch, default-off; it is archived externally, not present in main runtime, and has no production or art approval.
- Not recomputed this run: no need to re-analyze the prior48; their 2026-12-15 notes/matrix stay as historical evidence. Earlier notes mention old automatic ids in technique records; the index is authoritative for IDs. New source names are exact index filenames.

## How to resume

1. Re-run the index command above from a clean task branch/worktree. Expect 74 unchanged/reused and stable V01–V74; any new/modified item is the only work to inspect.
2. Read new contact sheet(s) and detailed frames with an image reader. Never infer a technique from title; record visible timestamps/code/values and confirmed vs inferred vs not-verified. Audio remains blocked unless an authorised local ASR is supplied later.
3. Map to existing Dioramates capability before coding; only promising, measurable, architecture-compatible ideas get an isolated opt-in prototype. Keep backend/shared runtime untouched on main until validated + human reviewed; do not add combat/boss/gacha/store/paid features or replace owner trees.
4. After each run: update index learning blocks, `docs/techniques/TECHNIQUE_INDEX.md`, `TECHNIQUE_STATUS.md`, backlog, records/experiments, `content/techniques.json`, `npm run format`, `npm run bible:sync`, integration register, tests/build. Mark complete only with verifiable evidence; no new validated without with/without measured improvement.
