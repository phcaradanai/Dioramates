# ADR 0019: Measure GPU time, and compare builds by alternating them

Status: accepted
Date: 2026-12-11

## Context

The first Milestone 02 desktop self-test looked like a regression: frame time at the medium and high tiers was 8 % and
24 % above the Milestone 01 report. Two things were wrong with that comparison, and a third thing was hiding behind it.

1. **The baseline was another day's run.** `reports/m02/baseline/perf-desktop-m01.json` was recorded on an idle machine
   in a different state (browser tabs, GPU clocks). Putting the Milestone 01 build and the Milestone 02 build through the
   same self-test **alternately**, in the same minutes, moved the Milestone 01 frame time from 2.5 ms to 4.2 to 5.4 ms.
   The CPU side of the two builds was equal (frame time -2 % / -3 % / -2 % at low / medium / high, CPU % within 3 %).
2. **"Frame ms" is mostly waiting.** The page measures the wall time of `update + render`, which for a GPU-bound
   frame is the driver waiting on the GPU. At 60 fps the whole renderer process uses about 2.5 % of one core.
3. **Nothing measured the GPU.** `EXT_disjoint_timer_query_webgl2` works in this Electron (Chrome 156). With it, a first
   alternating A/B (30 s active-only sets) put Milestone 02 at **+14 % / +47 % / +60 %** GPU time (low / medium / high)
   against Milestone 01, with 13 to 17 % more triangles. That started the scene census behind ADR 0020. **It did not
   reproduce.** In the later sets (Results, below) Milestone 02 *without* the diet is 6 to 10 % *below* Milestone 01.
   Both builds ran at about twice the frame time and CPU load in that first set (Milestone 01, medium tier: 4.2 to
   5.4 ms against 2.2 ms later), so it was recorded on a loaded machine, and a timer query also counts the time the GPU
   spends on other processes' work between its two markers. That is the most likely reason, not a proven one, and that
   protocol was not repeated. Nothing in this ADR or in ADR 0020 rests on the +47 %.

Cross-process GPU time is also noisy: on this integrated GPU, in the first protocol (30 s active-only sets) repeated runs
of one build varied by about 25 % at the medium and high tier (3.1 to 4.6 ms for the same build); in the later sets the
spread of the active phase has a median of 10 % over its 20 cells and a worst case of 27 %, and that of the idle and
background phases reaches 22 % and 36 %. A single run cannot
attribute a 10 % effect, and one alternating set can be wrong altogether (the first one was): repeat a surprising
result under a second, cleaner protocol before acting on it.

## Decision

1. **GPU time is a first-class measurement.** `src/render/gpuTimer.ts` wraps `world.render()` in a timer query kept in a
   small ring (results arrive two or three frames late, a disjoint event discards the samples in flight, nothing is
   issued while it is off). The desktop self-test reports `gpuMs` / `gpuMaxMs`; Studio → Performance shows it live.
2. **Two builds are compared by alternating runs**, never by a stored report: A B A B A B on the same machine in the same
   minutes, the same protocol, the Studio tabs parked, at least three rounds, the median of each side.
   `tools/perf-compare.ts` prints the "a -> b (change %)" table per phase and tier from the report files.
3. **Two content or geometry variants are compared inside one page**: `setContent(variant)`, 1.5 s warm-up discarded,
   3.5 s sampled, simulation paused, the order reversed on odd cycles, six cycles, medians. In-page, the six samples of
   one variant spanned 4 % (medium) to 9 % (high) where cross-process runs of one build had a median spread of 10 % and a worst case of 36 %.
4. **Count before changing.** `world.diagnostics()` (Studio → Performance → Scene diagnostics) lists meshes, draw calls,
   triangles and the shadow-pass triangles per part of the scene, counted from the buffers.
5. **A gain is claimed with its metric, its tiers and its method** (Bible 10, "How a comparison is made").
6. **The bud light stays.** ADR 0018 keeps the creature's bud light in the scene at intensity 0 by day instead of toggling
   `visible` (which recompiles every lit material at dusk). Hiding it again by day, A/B-tested over three alternating runs
   per side, bought nothing measurable (GPU: low 2.63 -> 2.61 ms, medium 4.49 -> 5.04, high 4.46 -> 4.02, inside the 25 %
   run-to-run noise), so the 527 ms dusk hitch fix costs nothing.

## Results

Two alternating sets, both on the real desktop window (460 x 430, GPU timer on, 15 s sets, Studio tabs parked), each cell
the median of three runs per side. "Milestone 01" is its head `14431e2` with the same instrumentation added.

**Set 1: Milestone 01 against this branch**, alternating M01 M02 M01 M02 M01 M02, the full protocol (4 tiers x 3 phases;
`reports/m02/ab/fin-*.json`; every phase and metric in `reports/m02/perf-comparison.md`). The three runs of one build
agree within 10 % in the active phase; the idle and background phases vary more (up to 22 % and 36 % for GPU time), so
read those rows as a trend.

| active phase | GPU ms | CPU % (1 core) | triangles, all passes | draw calls |
|---|---|---|---|---|
| eco | 1.18 -> 0.62 (-47 %) | 1.91 -> 1.66 (-13 %) | 539 k -> 205 k (-62 %) | 174 -> 154 |
| low | 1.98 -> 1.14 (-43 %) | 2.13 -> 1.73 (-19 %) | 979 k -> 359 k (-63 %) | 319 -> 304 |
| medium | 1.97 -> 1.24 (-37 %) | 3.11 -> 2.71 (-13 %) | 1018 k -> 377 k (-63 %) | 300 -> 284 |
| high | 3.15 -> 1.28 (-59 %) | 3.30 -> 2.70 (-18 %) | 1058 k -> 396 k (-63 %) | 301 -> 287 |

- Over all 12 tier x phase cells: GPU time -23 % to -59 % (median -39 %), CPU -4 % to -22 % (median -12 %), triangles
  -62 % to -63 %, draw calls -5 % to -12 %, memory -2 % to +1 % (476 to 528 MB for the whole process tree, level with
  Milestone 01), JS heap -15 % to +1 % (17 to 29 MB). Wall-clock frame time is within -16 % to +8 %: it was never the metric.
- The idle phase, which is what a player pays all day: CPU 0.98 to 1.88 % of one core (budget 4 %), 15 to 30 fps.
- Worst frame, in this set only: Milestone 01 showed a worst GPU sample of 82 to 84 ms at the high tier and 10 to 11 ms at
  the medium tier, in all three runs; this branch showed 2.6 to 3.3 ms at both. Set 2, where only the tier changes between
  sets, shows no such stall in either build (Milestone 01 worst frame 3.9 ms at the high tier). So the stall belongs to
  entering a tier from a throttled phase; it is consistent with a first-use shader compile (this branch compiles ahead of
  time, `prewarm()`, ADR 0018) but it was not isolated.

**Set 2: three builds, to separate the diet from the rest.** Milestone 01, this branch with the geometry diet switched
off (tessellation off and the Milestone 01 scatter detail: a content-only change), and this branch as shipped; three
rounds, the order rotated each round, active phase (`reports/m02/ab/tri-*.json`). Each cell reads Milestone 01 -> no
diet (change from Milestone 01) -> shipped (change from Milestone 01).

| active phase | GPU ms | CPU % (1 core) | frame ms | triangles (k) | draw calls |
|---|---|---|---|---|---|
| eco | 1.12 -> 1.05 (-6 %) -> 0.65 (-43 %) | 1.88 -> 1.75 (-7 %) -> 1.68 (-11 %) | 2.11 -> 2.13 (+1 %) -> 2.08 (-1 %) | 539 -> 630 (+17 %) -> 205 (-62 %) | 174 -> 155 (-11 %) -> 154 (-12 %) |
| low | 1.70 -> 1.60 (-6 %) -> 1.15 (-33 %) | 1.69 -> 1.73 (+2 %) -> 1.72 (+2 %) | 2.37 -> 2.44 (+3 %) -> 2.50 (+5 %) | 975 -> 1106 (+13 %) -> 355 (-64 %) | 300 -> 285 (-5 %) -> 285 (-5 %) |
| medium | 1.84 -> 1.66 (-10 %) -> 1.31 (-29 %) | 3.08 -> 2.76 (-10 %) -> 2.83 (-8 %) | 2.18 -> 2.20 (+1 %) -> 2.21 (+1 %) | 1024 -> 1184 (+16 %) -> 382 (-63 %) | 322 -> 306 (-5 %) -> 306 (-5 %) |
| high | 1.87 -> 1.75 (-7 %) -> 1.25 (-33 %) | 3.11 -> 2.81 (-10 %) -> 2.79 (-10 %) | 2.14 -> 2.16 (+1 %) -> 2.17 (+1 %) | 1062 -> 1245 (+17 %) -> 400 (-62 %) | 319 -> 304 (-5 %) -> 304 (-5 %) |

- **Without the diet this branch is already 6 to 10 % cheaper on the GPU than Milestone 01**, although it draws 13 to 17 %
  more triangles. Probable reasons, not isolated: one baked ground texture instead of a transparent blob mesh per prop
  (less overdraw), and 5 to 11 % fewer draw calls.
- **The diet alone is worth 39 % / 28 % / 21 % / 29 % of the GPU time** (eco / low / medium / high) and 67 to 68 % of the
  triangles. In the Studio page, alternating four variants inside one page, it was 26 % (medium) and 18 % (high)
  (ADR 0020). Two methods, the same order of magnitude.
- CPU is level to lower (-11 / +2 / -8 / -10 %): the +2 % at the low tier is inside the run spread (20 to 24 %). Wall-clock
  frame time is within -1 % to +5 %.
- The two sets agree on the direction and roughly on the size. Taking the smaller of the two in each cell, the GPU time of
  this branch is **43 % / 33 % / 29 % / 33 % below Milestone 01** (eco / low / medium / high; the medium tier is the
  desktop default).

**Absolute numbers do not transfer between sessions.** The same Milestone 01 build measured 3.6 ms GPU at the medium tier
in the first (loaded-machine) protocol and 1.8 to 2.0 ms in the two later sets, and its wall frame time 4.2 to 5.4 ms
against 2.1 to 2.2 ms. Only the alternating comparison inside one run set is meaningful, and only when the machine is quiet.

**Budgets, honestly** (`standards.performance.budgets`, all written in Milestone 01 before anything was measured):
idle CPU 4 % met (0.98 to 1.88 %); JS heap 140 MB met (17 to 29 MB); creature triangles 14 000 met (about 7 000);
scene triangles 220 000 met only at eco (205 k; 359 to 396 k elsewhere, every pass counted); draw calls 260 met only at eco
(154; 284 to 304 elsewhere); memory 450 MB **not met** (476 to 528 MB, level with Milestone 01). They were not moved to
fit the result: ADR 0020 "Not decided here".

## Consequences

- The Studio and the self-test now answer "what did this change cost the GPU?" without a second tool.
- `perf-desktop.json` rows gain `frameP95Ms`, `frameMaxMs`, `gpuMs`, `gpuMaxMs`; older reports still compare (missing
  metrics show as a dash).
- The self-test takes `--tiers=`, `--phases=` and `--out=` so a focused run (one tier, the active phase) is 40 s, not 3 min.
- Remaining GPU cost is fragment, shadow-map and overdraw work, not triangles (ADR 0020). Candidates, in the order of
  expected gain and with no change made yet: refresh the shadow map only when something in it moved, a cheaper grass
  fragment path, a lower shadow-map size at the low-DPR tiers.
- Not built: an Electron-side variant harness (`--ab=`). The in-page alternation covers it from the Studio; cross-process
  alternation covers builds.
