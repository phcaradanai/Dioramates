# Continuous technique learning — `game-learning/technic` runbook

Status: **provisional knowledge run completed 2026-12-15** (48/48 sources analyzed). Owner approval: none implied.
Workflow skill: `.agents/skills/continuous-technique-learning/SKILL.md`. ADR: `bible/decisions/0036-continuous-video-learning-and-admission-gate.md`.
Deliverables: [video-index.json](video-index.json) · [ANALYSIS.md](ANALYSIS.md) · [technique-matrix.md](technique-matrix.md) · [BACKLOG.md](BACKLOG.md).

## What was indexed

| | |
|---|---|
| Source directory | `C:\Users\phcar\game-learning\technic` (read-only; never modified/moved) |
| Files | **48 MP4**, 0 subdirectories, **410,153,250 bytes (0.38 GiB)**, 37.96 minutes total |
| Unique content hashes | 48 SHA-256, **0 duplicates**; 48 `new`, 0 modified/unchanged vs previous index (previousTotal 0) |
| Streams | 48/48 audio present; **0 embedded subtitle streams** |
| Priority routing | P0 8 · P1 8 · P2 2 · P3 30 (filename-based; corrected by viewing for V02/V19/V23/V34/V36/V38 etc.) |
| Extraction | 692 JPEG keyframes (≤720 px wide), 48 labelled contact sheets, 37 scene cuts merged into sampling; 48 `.audio.m4a` extracted locally |
| Local evidence root | `C:\Users\phcar\Dioramates-recovery\20261215-1600-video-learning\` (`Vxx/contact-sheet.jpg`, `Vxx/frames/`, `Vxx/frames.json`, `Vxx/Vxx.audio.m4a`, `index-build.log`) |
| Analysis | P0/P1 by lead directly from all 16 sheets; P2/P3 by dedicated vision analyst from all 32 sheets (local `research/video-analysis-p2-p3.md` 150 KB + JSON, 32 records, 23 backlog entries) |
| Transcription | **BLOCKED** — no authorised local ASR/Whisper/Vosk and no paid API permitted; audio retained locally for future authorised transcription; no narration claims made |

Lightweight repo carries the index, analysis, matrix and backlog; large frames/audio/local full analyst notes stay in
the recovery archive per publishing policy. Raw MP4s are never copied into the repo.

## Incremental workflow (future runs)

```powershell
# 1. Scan + hash + reuse cached extraction; only new/changed videos are extracted.
node tools/learning/technic-index.mjs `
  --source "C:\Users\phcar\game-learning\technic" `
  --work "C:\Users\phcar\Dioramates-recovery\<timestamp>-video-learning" `
  --out "reports/learning/technic/video-index.json" --frames=12

# If FFmpeg is not at the default local path:
#   --ffmpeg "C:\path\to\ffmpeg.exe"   (or set FFMPEG_EXE)
```

- `contentStatus`: `new` (no previous item at path), `unchanged` (same path+size+SHA-256), `modified` (same path, new
  hash; `previousSha256` kept). `duplicateOf` marks content-hash duplicates at another path. `learning`/`analysis`
  blocks are preserved for unchanged items; new items start at `learning.status="new-not-studied"`.
- First run: 48/48 new, 48 extracted. Second run (`--no-extract`): **48 unchanged, 0 new, 0 modified, 48 reused, 0
  extracted** — verified.
- `--no-extract` refreshes metadata/hash only; `--force` re-extracts. If the work directory changes, pass the same
  `--work` to reuse cache or let it re-extract into the new directory.
- To add a new source directory: pass a different `--source`/`--work`/`--out`; the workflow generalises. Re-run
  after analysis and update `learning` blocks.

## How to resume after this run

1. Re-run the index command above; any source added/changed since 2026-12-15 appears as `new`/`modified`; 48 known files
   show `unchanged` and `reused` with existing `learning` blocks intact.
2. For each new/modified item: inspect its contact sheet (and 720 px frames when code/values matter); annotate its
   `learning` block (status, section, oneLiner, techniqueIds/backlogRefs, transcription limitation); add rows to
   `ANALYSIS.md`/`technique-matrix.md` and update `technique-matrix.md` summary counts.
3. For useful P0/P1/P2 items: apply the “Existing Knowledge First” check; only implement when there is a measurable gap
   that fits the shared stack. Add/extend `content/techniques.json` using its existing schema and honest status.
4. Run gates (`npm run check`, `build`, `production:smoke`, runtime evidence) and update the integration register.

## Open gaps / next learning targets

- **Audio/speech not transcribed** (blocked). If an authorised local ASR is supplied later, reuse the 48 `.audio.m4a`
  files under the local evidence root and timestamp against the existing sheets; only then claim narration insights.
- Backlog items with potential future value: H02-B01 planar reflection (perf-gated), H02-B02 weather layers, P1
  directed-feedback recipes (hatch/level-up/spin/dialogue), P2P3-B01 depth composition, P2P3-B12 idle-economy tuning
  (economy owner; tiny digits flagged), P2P3-B03 trail ribbon, P2P3-B23 grass debug view.
- Techniques marked `trial` here were **not** promoted to `validated`: no with/without benchmark was run (validation
  needs measured improvement over a control). They and all Sakura art remain provisional pending human review.
- No video content is executed; no external repository code/scripts were run for learning. External skill/tool
  decisions are recorded in `docs/learning/ADMISSION-GATE-2026-12-15.md`.
