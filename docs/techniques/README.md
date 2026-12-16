# Dioramates Technique R&D workstream

This directory is the persistent human-facing layer of the parallel Technique Research & Development workstream requested by the owner directive "DIORAMATES — CONTINUOUS TECHNIQUE LEARNING DIRECTIVE". It complements, rather than replaces, the existing single source of truth:

- [content/techniques.json](../../content/techniques.json) — machine Technique Library (51 records at the final 2026-12-16 single-main baseline: 35 trial, 9 studied, 5 validated, 2 rejected), mirrored to Bible chapter 11.
- [reports/learning/technic/](../../reports/learning/technic/README.md) — incremental video-learning runbook, hash index, prior full matrix/analysis/backlog.
- `docs/techniques/` — workstream index/status, per-batch observed analyses, individual records, isolated experiment results, evidence sheets and raw data.

## Read in this order

1. [TECHNIQUE_INDEX.md](TECHNIQUE_INDEX.md) — inventory diff, all 74 sourced and what each was decided to be.
2. [TECHNIQUE_STATUS.md](TECHNIQUE_STATUS.md) — lifecycle state, evidence summary, skills/tools actually used, integration boundary.
3. [BACKLOG.md](BACKLOG.md) — RND-B01…B07 deferred ideas and guardrails.
4. Analyses: [P0/P1 rendering-water](analyses/2026-12-16-p0-p1-rendering-water.md) · [P1 art/colour/light](analyses/2026-12-16-p1-art-color-lighting.md) · [P2 VFX/weather](analyses/2026-12-16-p2-vfx-weather.md) · [P3/P4 collection/camera](analyses/2026-12-16-p3-p4-collection-camera.md).
5. Individual records: [procedural caustic trial](records/procedural-caustic-light-network.md) · [shadow proxies](records/shadow-proxy-silhouette-bodies.md) · [sun shafts](records/canopy-modulated-sun-shafts.md) · [grass horizon culling rejected](records/grass-horizon-occlusion-culling.md) · [crown-lobe trees rejected](records/crown-lobe-foliage-cloud.md).
6. [Experiment: procedural caustic network](experiments/2026-12-16-procedural-caustic-light-network.md) with raw data under `experiments/data/` and own-render evidence under `evidence/`.

## State in one paragraph

On 2026-12-16 the R&D workstream reconciled the latest **74-video** inventory with the previous 48-video index: 48 unchanged and cached, **26 new actually inspected** from frames, transcription still blocked. **Final cleanup status:** the research knowledge is integrated into `main`; the original `research/technique-rnd` branch/worktree is retired after verified archival (external bundle + `refs/recovery/20261216-final/research-technique-rnd`). **No new validated technique, no new trial implementation on main, no human art approval and no new production standard.** Main now records four new knowledge/rejected entries (two `studied`, two `rejected`) and records the isolated caustic prototype as `studied` **archived-research metadata only**; its `uRndCaustic` implementation is not present in the active main water shader and exists only in the archive. The archived experiment was measured on one and four connected habitats in Studio Chromium; other ideas are backlog or explicitly rejected with measured/policy reasons.

## How to resume

- Archived source: branch `research/technique-rnd` tip `bf1aeae8a6ac7ee7b103d2b3fe7aa9b01e30a87e` (implementation `61f80b1f8173089abcdf40c6c3636081bf45bf73` over base `2fa1f298`), no active branch/worktree. Recovery ref `refs/recovery/20261216-final/research-technique-rnd`; bundle `C:\Users\phcar\Dioramates-recovery\20261216-1828-final-single-main\git\research-technique-rnd.bundle` (SHA-256 `A8BA515E…26D3`, verified); restoration instructions in that checkpoint's `archive/RESTORATION.md` and [INTEGRATION-STATUS](../consolidation/INTEGRATION-STATUS.md). The original branch decision record used the number ADR 0041, which on current main belongs to Coral Lagoon; it is preserved only inside the archived branch bundle and is not an active main ADR.
- Re-run `node tools/learning/technic-index.mjs --source "C:\Users\phcar\game-learning\technic" --work "C:\Users\phcar\Dioramates-recovery\20261215-1600-video-learning" --out "reports/learning/technic/video-index.json" --frames=12`. Same work dir reuses cached evidence; existing Vxx ids stay stable, new paths get next Vxx. Note: running it again updates `meta.generatedAt`; preserve `learning` blocks and re-check counts.
- Only analyze `contentStatus` new/modified. Confirm every sheet/key frame with an image reader; write observed evidence, then annotate index and docs. Do not claim audio content without authorised ASR.
- Prototype hooks are archived research-only. Do not restore or cherry-pick the default-off shader experiment into production without human art review, real Electron Desktop evidence, and explicit validation. On main the caustic record is `studied` and explicitly not implemented; on the archived branch it was an unvalidated `trial`. The archived prototype code is not part of the active baseline.
