# Baseline and before/after record

## What existed before this milestone (`main` @ `e77c1ea4`, H03 final)

- **One habitat at a time.** Four registered 3×3 scenes (`forest-glade`, `moonbell-springs`, `sakura-retreat`, `autumn-hollow`) with one shared `PocketWorld`; no connected four-habitat world, no chunk/habitat ownership, no tile-world cleanup/capacity report, no World Lab.
- **One perspective camera.** `PocketWorld.camera = THREE.PerspectiveCamera(24, 1, 0.1, 120)`; the desktop used the perspective `rig` (yaw/pitch/FOV/zoom/framing), Studio used OrbitControls or authoring presets; the hero framing was a 45°/33° perspective composition. No orthographic fixed-perspective camera, no cursor-centred zoom, no camera save/restore in the new sense, no focusHabitat/focusCreature/world overview profiles.
- **No central adaptive runtime.** Quality tiers scaled pixels/shadows/particles/AO; desktop had a simple phase cadence (`fpsActive/fpsIdle/fpsBackground`, idle-after-seconds) and hidden `setInterval`; there was no unified high/reduced/dormant AI cadence, no chunk culling (one habitat group), no effective overview LOD, no coverage guard, no user frame-cap setting, and no shell→page window-hidden signal (the hidden interval depended on `document.hidden`).
- **No measured 36-tile baseline.** Because 36 tiles were never rendered before this branch, the valid baseline for "before" is (a) the last packaged single-habitat measurements on `main`, and (b) the pre-optimization smoke measurement of the new orthographic world in this branch. Both are recorded below; neither is mixed with post-optimization numbers.

### Baseline A — packaged `main` desktop, real Electron, perspective camera (460×430, active, clear 16.2 h, 30 s/tier runs)

Source: `main:reports/autumn-hollow/desktop/selftest-h03-autumn-tiers.json`, `selftest-h03-final-package-medium.json` (also summarised in the H03 report/AGENTS status on `main`). The H03 report notes the packaged portable build and the 3.561–4.903 ms GPU range for medium across runs.

| Habitat / tier | fps | CPU frame ms | p95 ms | GPU ms | Draw calls | Triangles | Working set MB | CPU % |
|---|---|---|---|---|---|---|---|---|
| H03 medium (tiers run) | 59.80 | 5.95 | 8.95 | 3.561 | 786.0 | 1,051,065.5 | 936.8 | 5.35 |
| H03 medium (final package) | 59.84 | 5.39 | 6.54 | 4.903 | 804.4 | 1,049,481.6 | 907.5 | 5.03 |
| H03 high | 59.82 | 5.51 | 7.20 | 3.750 | 786.0 | 1,055,268.0 | 935.9 | 5.03 |
| H03 low | 29.90 | 5.63 | 7.47 | 2.660 | 786.0 | 1,041,123.5 | 901.7 | 2.90 |
| H03 eco | 22.55 | 154.68 | 606.30 | 15.124 † | 412.0 | 545,129.5 | 963.1 | 2.91 |
| H02 medium (before H03, for scale) | 59.80 | 5.87 | 8.45 | 6.186 | 767.5 | 2,004,744.0 | 1,222.5 | 5.55 |

† Pre-existing eco GPU-timer outlier and eco/low shortfalls on `main`; the milestone did not fix them (and eco GPU timer remains erratic here — see PERFORMANCE.md).

**Old Studio (perspective, high tier, 1440×1080, real captures) from the H03 report on main:** ~60–61 fps, 10.8–11.7 ms, **1,611–1,619 draw calls, 1.98–2.08M tris** (GTAO pass + full shadowed props). The saved perspective capture is `main:reports/autumn-hollow/studio-shots/studio-autumn-day.png` (copied for review as `visual/studio-before-h03-perspective.jpg`).

### Baseline B — new orthographic world before the Phase F optimization (this branch, pre-optimization build)

Measured by the same real Electron selftest against the first working orthographic build (8 s, medium, active, `--world=lab --view=world --weather=autumn`); raw log snapshot retained in the local recovery tree (`research/world-smoke/lab-world.stdout.log`), not in the repo because the report path was reused by the final run.

| Mid-run observation | fps | CPU frame ms | p50 / p95 / p99 ms | GPU ms | Draw calls | Triangles | Working set MB |
|---|---|---|---|---|---|---|---|
| First orthographic 4-habitat world, world overview, medium | 58.60 | 11.38 | 10.89 / 13.69 / 33.63 | 12.18 | 1,193.1 | 3,415,905 | 2,498.2 |

Studio high first working orthographic build, focus `autumn-hollow` **before the effective-overview coverage guard**: screenshot label **58 fps · 14.8 ms · 1,948 calls · 6.30M tris**; the step dump recorded 1,946–1,948 draw calls and 6,302,556 triangles (of which ~2.92M were shadow-pass triangles). A 35-visible-tile framing was being rendered as a full-quality "habitat" view with shadows, full scatter and every prop, then the shadow pass re-drew it.

## Baseline C — H03 perspective captures preserved for visual comparison

- `visual/studio-before-h03-perspective.jpg` ← `main:reports/autumn-hollow/studio-shots/studio-autumn-day.png` (1440×1080, perspective, GTAO on, old framing).
- `visual/desktop-before-h03-perspective-medium.jpg` ← `main:reports/autumn-hollow/desktop/h03-autumn/desktop-medium-autumn.png` (460×430, perspective, onboarding card visible as in the H03 evidence).

## What "after" means in this branch

- **Desktop after:** `desktop/<scenario>.json` (final suite), real Electron 45.7.0 on the production `dist/` of `feat/world-camera-scalability`, 460×430, isolated profiles. It is the dev Electron runtime against the built bundle, **not a newly packaged portable `.exe`** — see KNOWN-LIMITATIONS. The packaged smoke on `main` remains the packaging reference; packaging itself was not changed.
- **Studio after:** `studio/studio-lab-report.json`, `studio/lab-export-benchmark.json`, 14 PNGs from the real Studio World Lab at 1440×1080, GPU timer off.
- **Before/after numbers:** PERFORMANCE.md (measured tables, target scorecard, bottleneck attribution, weak/strong optimization outcomes).

## Honest reading of the before/after

1. **Solo H03 at medium in the new orthographic runtime is not cheaper overall than the old perspective build.** GPU time and working set improved slightly (4.69 vs 4.90 ms; 892 vs 908 MB) and frames still hold ~59.95 fps, but CPU frame time rose (7.82 vs 5.39 ms) and process CPU% rose (6.85 vs 5.03). The new adaptive passes, chunk/prop bookkeeping, orthographic camera update and larger filled diorama are the plausible causes; a controlled profiling breakdown was not completed. Reporting it as a win would be dishonest. It does meet the ≤10 ms GPU solo target and fails ≤5 ms CPU / ≤150 calls / ≤300k tris / ≤600 MB.
2. **The 36-tile world at overview is ~3.2× the triangles and ~2.0× the working set of the heaviest prior single habitat**, with ~59–60 fps active at medium/high but ~11.6 ms GPU, ~12 ms CPU frame, ~1,190 calls and ~2.5 GB working set. All headline provisional budgets for 36 tiles are unmet.
3. **Adaptive views do pay off:** following one creature is 268 calls / 487k tris / 4.09 ms GPU; a close view is 574 calls / 2.35M tris / 9.99 ms GPU; the overview is 1,190 calls / 3.37M tris / 11.64 ms GPU (desktop medium). The coverage guard cut the worst connected-world "habitat" case roughly in half on triangles versus the pre-fix Studio measurement (6.30M → 3.24M) and removed a doubled shadow pass; explicit world overview only improved ~1 % because its cost is dominated by unique detailed prop meshes, not by LOD thresholds.
4. **Visual before/after is a deliberate change, not a regression pass:** orthographic fixed 45°/33° framing, no GTAO pass under ortho, shadows off in overview, and taller/higher-detail props at the overview scale than a perspective hero shot. See VISUAL-REVIEW.md; human art approval is pending. All captures are provisional.
