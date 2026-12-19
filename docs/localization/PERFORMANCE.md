# Localization Performance and Footprint

Scope: bounded regression evidence for adding Thai + English localization to DIORAMATES. It is **not** a release
performance certification or a soak. Raw measurements are in
[performance.json](../../reports/production/localization/performance.json) and
[microbench.json](../../reports/production/localization/microbench.json); the scripts are
`tools/evidence/localization-perf.mjs` and `tools/evidence/localization-microbench.mjs`.

Machine: Windows x64, AMD Ryzen AI 7 350 w/ Radeon 860M, 16 logical CPUs, 31.1 GB RAM, Node v26.13.1; Electron 45.7.0
development runtime. Baseline = pre-localization `main` commit `e978a72babb22448b1d1c2feae5b7a8935bcc29c` in a temporary
detached worktree (`../Dioramates-l10n-baseline`), built with the same `npm run build`; localized = this branch's working
tree built to `dist/`. The worktree is measurement-only and is removed at handoff; its commit id is recorded in
`performance.json`.

## What was measured

1. **Real Electron A/B** (`localization-perf.mjs --seconds=5`): each app runs its own existing selftest harness with
   `--selftest=5 --tiers=medium --phases=active` against an isolated Low-integrity profile, with the harness-only
   `--no-sandbox` switch. Runs alternate **baseline → localized → localized → baseline** (`A B B A`) on the same machine
   to reduce time drift. The localized run uses the default English UI on a fresh profile; it measures the whole shared
   game runtime with the localized overlay/catalogs loaded, not Thai-text shaping cost.
2. **Engine microbenchmark** (`localization-microbench.mjs`): pure Node against the real catalogs and `LocalizationService`
   — catalog parse, cold first render of every key, cached static/parameterized/plural/select lookups and locale-switch
   listener fan-out. No Electron/GPU involved.
3. **Bundle/footprint diff** from the two built `dist/` trees.

## Real Electron A/B (medium graphics, active phase)

| Run (order) | FPS | frameMs mean | P50 ms | P95 ms | P99 ms | max ms | GPU ms | calls | triangles | heap MB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| baseline 1 | 59.94 | 2.37 | 2.30 | 3.22 | 3.84 | 4.0 | 4.082 | 157 | 1,816,752 | 118.94 |
| localized 1 | 59.94 | 2.29 | 2.24 | 3.02 | 3.56 | 4.1 | 4.096 | 157 | 1,815,994 | 122.08 |
| localized 2 | 59.96 | 2.77 | 2.56 | 3.84 | 4.72 | 5.7 | 3.912 | 156.6 | 1,816,194 | 121.92 |
| baseline 2 | 59.98 | 2.33 | 2.26 | 3.22 | 3.86 | 5.2 | 3.840 | 157 | 1,816,908 | 209.32 |
| **median / mean — baseline** | **59.96** | 2.35 / 2.35 | 2.28 / 2.28 | 3.22 / 3.22 | 3.85 / 3.85 | 4.6 / 4.6 | 3.96 / 3.96 | 157 / 157 | 1,816,830 / 1,816,830 | 164.13 / 164.13* |
| **median / mean — localized** | **59.95** | 2.53 / 2.53 | 2.40 / 2.40 | 3.43 / 3.43 | 4.14 / 4.14 | 4.9 / 4.9 | 4.00 / 4.00 | 156.8 / 156.8 | 1,816,094 / 1,816,094 | 122.00 / 122.00 |
| delta of medians | −0.02% | +7.66% | +5.26% | +6.52% | +7.53% | +6.52% | +1.01% | −0.13% | −0.04% | −25.67%* |

\* **Heap is too noisy in this short run to support a memory claim.** The two localized runs are stable at 122.08/121.92 MB
and baseline run 1 is 118.94 MB; baseline run 2 reports 209.32 MB in an otherwise identical process, which inflates the
baseline median/mean. That is a heap-sampling/GC-timing outlier or process-state artifact, not evidence that localization
saves memory. Do not quote the −25.67% row as an improvement. A longer soak is needed to characterize heap precisely.

Interpretation:

- **FPS is unchanged at the 60 Hz cap** (59.94–59.98 both sides; median −0.02%). GPU time is within 0.04 ms of baseline
  median (+1.0%); draw calls and triangle counts are identical within run noise, as expected — no rendering work changed.
- Sub-millisecond CPU frame-time numbers are **mixed across rounds**, not a consistent regression: localized run 1 is
  faster than both baseline rounds on frameMs/P50/P95/P99, while localized run 2 is slower across those same fields.
  With n=2 per side and a 5-second window, a ~0.2 ms median difference cannot be separated from scheduling, thermal or
  GC noise. Median frame/P95 remain far below the 16.7 ms budget for 60 FPS.
- **Conclusion:** no material performance regression was measured in this bounded A/B (same 60 FPS, GPU/calls/triangles
  flat). We do **not** claim a sub-millisecond frame-time improvement or equivalence with statistical confidence, and a
  long soak/packaged benchmark matrix was not rerun for this pass. The project's rule is to report raw rounds rather
  than hide an inconsistent sub-ms delta; no repeatable material regression exists in this evidence.

## Engine microbenchmark (pure Node, real catalogs)

Catalogs: 26 JSON files per locale; English 105,727 B / 1,527 keys, Thai 185,520 B / 1,527 keys (raw file bytes). Reading
and parsing all 52 files took **10.7 ms** in this run (includes Node file I/O; the browser bundles them and parses once at
module evaluation).

| Workload | en-US | th-TH |
|---|---:|---:|
| Cold first render of **all 1,527 keys** with representative params (new service, no cache) | 22.45 ms total · 14.70 µs/key · 0 diagnostics | 9.35 ms total · 6.12 µs/key · 0 diagnostics |
| Cached static copy (panel-repaint pattern, 200k calls) | 302.9 ns/op · 3.30M ops/s | 229.3 ns/op · 4.36M ops/s |
| Cached parameterized message (100k calls) | 388.0 ns/op · 2.58M ops/s | 410.8 ns/op · 2.43M ops/s |
| Cached plural message with changing count (100k calls) | 1,886 ns/op · 530k ops/s | 931.8 ns/op · 1.07M ops/s |
| Select-branch message (50k calls, alternating branch) | 18.0 µs/op · 55.5k ops/s | — |
| Locale switch + one synchronous subscriber fan-out (10,000 switches in 2.31 ms) | — | **0.2 µs/switch** (9,999 notifications; the first switch was a no-op) |

`cacheAfter: { parsed: 7, rendered: 134, diagnostics: 0 }` after the benchmark. Timings vary by a few percent between
runs with machine state (an earlier pass measured ~0.24–0.30 µs static hits and ~1.4 µs English plural); the order of
magnitude is what matters. A cold render of **every** string in the game is ~10–22 ms once; normal panel repaints hit
Map caches in hundreds of nanoseconds, many orders of magnitude cheaper than a frame. ICU plural/select branches parse
once per template and render through the same bounded caches.

These numbers describe copy resolution only. The UI does not call `t()` from the rAF/render/simulation loop: copy is
resolved on DOM render, event/toast creation, and language change. `setLocale` synchronously re-renders overlay copy and
then updates the DOM; it does not rebuild or re-simulate the world. The E2E confirms the same `world`, `ledger`,
`weather`, `player` objects and unchanged progress across a real English→Thai switch.

## Bundle / dist footprint

Both trees built with `npm run build`; `dist/` includes the large game assets, so percentages are dominated by unchanged
payload.

| Item | Baseline | Localized | Delta |
|---|---:|---:|---:|
| `dist/` total | 536,209,591 B | 536,761,746 B | **+552,155 B (+0.103%)** |
| JS total (`dist/assets/*.js`) | 6,687,950 B | 7,010,020 B | +322,070 B |
| desktop chunk (raw / Vite gzip report) | `desktop-CrZjUeBs.js` 182,855 B / 60.16 kB gzip | `desktop-O17bHz8I.js` 492,793 B / 127.93 kB gzip | +309,938 B raw / +67.77 kB gzip |
| `performanceRuntime` chunk raw | 5,943,530 B | 5,955,657 B | +12,127 B |
| `dist/fonts/` | none | 223,032 B, 2 files: Noto Sans Thai variable TTF 218,652 B + OFL license 4,380 B | +223,032 B |

The desktop entry grows because both complete locale catalogs (en-US + th-TH, 26 catalogs each; ~105.7 KiB + 181.2 KiB
raw catalog bytes) and the typed content helpers are bundled for synchronous, offline, first-paint rendering in both
languages. There is no runtime catalog fetch or code-split loading state, by design (the desktop shell must open directly
into fully localized onboarding and never show keys or a spinner). The Thai face is one local variable TTF (~219 KB)
plus its license; no second face, no CDN, no unused IBM Plex files and no source maps are shipped. IBM Plex evaluation
files remain under ignored scratch only.

## Not measured / limits

- Only `medium` graphics, `active` phase, 5-second windows, two alternating rounds per side, one machine/GPU. This is a
  regression spot-check, not the full `npm run perf:desktop` tier/phase matrix, a soak, or a packaged installer run.
- The A/B measures the localized build with its default English UI; it does not isolate Thai glyph shaping or repeated
  Thai panel re-renders. Thai text is DOM text in the overlay, loaded once via the bundled variable face; the E2E
  confirms it renders at Mini/Standard/Max/125% with no layout overflow. A dedicated Thai-vs-English paint benchmark was
  not performed and no numeric claim is made for it.
- Heap has high run-to-run variance (see footnote); memory impact is not concluded from this evidence. The intended
  footprint is ~0.32 MB additional JS + ~0.22 MB font (~0.54 MB in `dist/`), all cached/one-time.
- No packaged exe/portable artifact was rebuilt; no FPS improvement claim is made. Local-only evidence; no public push.
