# R08 Fresh Bounded Desktop Measurements — 2026-12-16 (continuation 02)

**Status: fresh bounded measurements complete; BL-0022 remains open / G09 not qualified.** This is a new bounded measurement of the pre-existing integrated `dist/` on real Electron 45.7.0 dev runtime (not a packaged `.exe`). It is **not** a full R08 B01–B07 matrix, power/VRAM measurement, adaptive-pressure run or 8 h/24 h soak. No prior number is presented as fresh.

## 1. Artifact, provenance and exact commands

- **Measured artifact:** the existing `dist/` was not built, edited or replaced by this workstream. Recorded as **253 files / 573,889,838 bytes**, latest file mtime **2026-12-16T15:54:32.034Z** (22:54:32 +07), aggregate SHA-256 **`fe6015afdbd75b3910a15c2f4eed16faf9541156de3315e4d8c0a79dafec0162`** (SHA-256 over sorted `relativePath`, byte size and per-file SHA-256 for every file under `dist/`). Identical aggregate and file count before and after: `distUnchangedDuringRun: true`.
- **Main code / repo:** `feat/continuation-02`, HEAD `d70bfb2f89cfa2eeca1934d82e232a7c85f32c53` (`d70bfb2f`, docs(production): record final asset verification counts, 2026-12-16 23:01:11 +0700). Per the continuation-02 brief, the existing integrated `dist/` was built from main code `d70bfb2f`. Other workstreams had concurrent working-tree edits while this suite ran; this workstream made none of those edits and measured only the hash-identified `dist/` above. **Any subsequent rebuild is a new artifact and is not covered by these numbers.**
- **New script:** [`tools/evidence/r08-performance.mjs`](../../../tools/evidence/r08-performance.mjs). Raw evidence under [`reports/production/r08-performance/`](../../../reports/production/r08-performance/): aggregate [`summary.json`](../../../reports/production/r08-performance/summary.json), [`dist-provenance-before.json`](../../../reports/production/r08-performance/dist-provenance-before.json), `raw/`. No commit was made.
- **Exact commands from repo root (Node v26.13.1):**

```powershell
# Pilot row (report at 16:30:54Z, 19.3 s process, 20.4 s wall); raw reused below
node tools/evidence/r08-performance.mjs --label=fresh-r08 --out=reports/production/r08-performance --only=solo-h01-low-fg30 --skip-probes
# Remaining 11 scenarios + both probes, reusing pilot raw report
node tools/evidence/r08-performance.mjs --label=fresh-r08 --out=reports/production/r08-performance --resume
```

- Resume suite ran **2026-12-16T16:31:24.147Z to 16:37:01.568Z**, wall **337.4 s**; including the pilot, active wall time was about **6.0 min**, inside the 10–12 min bound. **12/12 scenarios exit 0, 2/2 probes exit 0 (9 snapshots each), 0 timeout, 0 probe console/page errors.** The job had already completed exit 0 with all outputs saved before the lead rebuild request; no Electron was launched afterwards and no Electron processes remain.
- Exact argv per row is saved in `raw/<scenario-id>/run-meta.json` (`launchedArgs`). The script spawns `node_modules/electron/dist/electron.exe` from the repo root with `PB_USER_DATA=<stage>/profiles/<id>`, `ELECTRON_RUN_AS_NODE`/`PB_IPC_DEBUG` removed, and all Electron outputs (`--out`, `--shots`, isolated profile) under `%TEMP%\pb-r08-performance-<stamp>-<pid>` made Low integrity with `icacls … /setintegritylevel (OI)(CI)Low /T /Q`. Primary max-world row effective argv: `. --no-sandbox --selftest=10 --tiers=user --phases=active --out=<stage>/…/report.json --shots=<stage>/…/shots --world=lab --view=world --weather=autumn --hour=16.2 --tour --perf={"graphicsQuality":"medium","focusedFps":60,"unfocusedFps":22,"backgroundPolicy":"adaptive","adaptiveGraphics":false}`.

### Dist key assets (all 253 files are hashed in `dist-provenance-before.json`)

| Asset | Bytes | mtime (UTC) | SHA-256 |
|---|---:|---|---|
| `assets/desktop-Doz8tixd.js` | 57,703 | 2026-12-16T15:54:31.972Z | `6ffa5d941c9c0f062e683c47f15d549b2c36ca9ea9cf1cc2514cb25dd079bf06` |
| `assets/desktop-RMVg9oE2.css` | 17,039 | 2026-12-16T15:54:32.030Z | `c3a8964bf6d06f71563da6ec973cbd2fbb394d293caf5231dae7cc58a2411717` |
| `assets/performanceRuntime-CvMZYbKy.js` | 5,762,041 | 2026-12-16T15:54:32.003Z | `1738e7883e000effcb6dd6f5653db2687f470276c969e1cc377e0f56bae1e856` |
| `assets/worldLayout-CXMoy60H.js` | 2,795 | 2026-12-16T15:54:32.003Z | `901c5d2ad2dd9beba8b3609294abc4722fa899502fffce9064a4ac505546b4f1` |
| `desktop.html` | 1,060 | 2026-12-16T15:54:32.030Z | `cf29f571687ddbc7aca502feba6a332c50f8f1f4b1376b6a11a6184a046b86fb` |

Studio assets were hashed too (`assets/studio-CBtalpHe.js`, `assets/studio-CmjVJpRv.css`) but no Studio result is claimed.

### Environment

| Item | Recorded value |
|---|---|
| Runtime | **Electron 45.7.0 dev runtime on built `dist/`** (`node_modules/electron/dist/electron.exe .`), `packaged:false`; Chromium 156.0.8078.129, Electron Node 24.23.0. Not a packaged portable `.exe`. |
| Launch workaround | `--no-sandbox` because this Windows session lacks normal Electron sandbox availability; isolated `PB_USER_DATA` and all Electron write targets in a dedicated Low-integrity temp staging dir. Normal-integrity Node copies raw outputs into the repo. No real player profile used. |
| Machine | Windows 10.0.26300 x64; AMD Ryzen AI 7 350 w/ Radeon 860M; 16 logical CPUs; 31.1 GB RAM. Electron basic GPU info ids 4098:4372, 5140:140, 4130:6128 (`active:false` in basic payload); normal desktop ANGLE/D3D11 path. |
| Display / window | 1920×1200 display, work area 1920×1152, scale factor 1 (DPR 1), reported displayFrequency 60 Hz, depth 24. Desktop bounds x1442 y704 w460 h430. Viewport 460×430, DPR 1 in every row. |
| Effective budgets (fresh diagnostics) | **Low:** pixel ratio 0.75, render pixels 345×323, shadows off (512 map recorded), caster budget 0, overviewShadows false, vegetation 0.55, particles 0.5, overview vegetation 0.14, overview particles 0.25. **Medium:** ratio 0.90, 414×387, shadows on 1024 map, caster budget 160, overviewShadows false, vegetation 0.80, particles 0.75, overview vegetation 0.18, overview particles 0.30. **High:** ratio 1.00, 460×430, shadows on 2048 map, caster budget 4096, overviewShadows false, vegetation 1.0, particles 1.0, overview vegetation 0.22, overview particles 0.35. AO/post off in existing presets under orthographic World Camera; textures native; MSAA fixed. |

## 2. Method and definitions

- **Harness:** current `electron/main.cjs` selftest in existing `PERF_MODE` (`--selftest=<seconds> --tiers=user --phases=… --perf=<json>`) driven by the real desktop page. `--perf=<json>` applies requested `PerformanceSettings` via the real page (`PerformanceRuntime.updateSettings`). Controlled rows use `adaptiveGraphics:false`, so the requested budget is measured unchanged and `presetId` reads `custom`. The explicit Balanced-default row uses `adaptiveGraphics:true` and reports `presetId:'balanced'`.
- **Scene/camera/weather:** every row passed `--weather=autumn --hour=16.2` (clear fixed 16.2 h). Solo rows: `--scene=forest-glade --view=world` = H01 forest-glade 9-tile orthographic overview, camera tour ON. World rows: `--world=lab --view=world` = four connected production habitats (forest-glade, moonbell-springs, sakura-retreat, autumn-hollow), 36 tiles, four authored creatures, tour ON except `world-lab-medium-static-fg60` where tour is OFF. Solo uses a fresh isolated profile and reports `creatures:0` — no adopted creature/save; it is the H01 nine-tile geometry/world baseline, not a progressed collection. World Lab is the existing technical stress fixture. All rows are active foreground or real-blur unfocused rendering, not idle.
- **Warm-up and sample window:** after a phase payload, the shell waits **4,500 ms** (PERF_MODE warm-up), clears `latestStats`, calls `window.pb.performance.restartMeasurement()`, then averages the page's **1 Hz** reports for `seconds / phaseCount`. Single-phase rows measured **6 s**, except `world-lab-medium-fg60` **10 s**, `solo-h01-high-fg60` **8 s**, `world-lab-high-fg60` **8 s**. Multi-phase rows use `--selftest=18` for three phases = **6 s per phase** (`world-lab-medium-constant-unfocused` `--selftest=12` / two phases = 6 s each), each phase with its own 4.5 s warm-up. First 1 Hz sample after a boundary can be 59 or 58.9 fps because it straddles the boundary; whole-ring values are also given.
- **fps mean** = arithmetic mean of 1 Hz page `fps` reports (rendered frames per wall second per shell second); **(ring fps)** = `performance.measuredFps` over rendered-frame timestamps. Caps are targets, not guarantees.
- **Frame interval p50/p95/p99/max** = rendered-frame rAF pacing over the whole ring (`performance.frameIntervalMs`). **CPU frame mean** = ring mean of page CPU time for `world.update + world.render` submission (`performance.cpuFrameMs.mean`), not total Electron process CPU. **GPU timer mean (max)** = existing `EXT_disjoint_timer_query_webgl2` timer averaged per 1 Hz report with worst per-second GPU max in parentheses (`result.gpuMs`/`gpuMaxMs`); **supported and non-null in all 17 rows** (`performance.gpu.available:true`). Never inferred from CPU.
- **Calls** = mean of 1 Hz `renderer.info.render.calls` (`result.calls`); **Triangles** = last measured 1 Hz `renderer.info.render.triangles` (`result.triangles`). These are renderer-reported totals (actual issued passes), distinct from main-pass buffer counts in §4.
- **JS heap mean** = mean of 1 Hz `performance.memory.usedJSHeapSize` (`result.heapMB`). **Working set mean** = mean of shell 1 Hz `app.getAppMetrics()` sum of `workingSetSize` across Electron processes (`result.process.series[].memMB`: browser+GPU+utility+tab/JS); not private working set and not VRAM. The page diagnostic `memory.processWorkingSetMB` was **`null` in all 17 rows** (field not populated in this harness), so the shell series is the working-set source. **GPU estimate** = page diagnostic `performance.memory.gpuResourceEstimateMB`, existing JS-side resource-byte estimate (§4.3), **not measured VRAM**.
- **Probe rows are separate:** `runtimeProbe`/`renderBreakdown`/`gpuEstimate` snapshots come from two short Playwright-attached read-only launches; their own FPS is not a benchmark row.

## 3. Fresh results (all from the 2026-12-16 run unless explicitly labelled historical in §6)

### 3.1 Foreground active single-phase rows

All `policy.mode:'focused'`, Electron window focused and visible. Settings shown as `graphicsQuality focusedFps/unfocusedFps backgroundPolicy`; `AG-off/on` = Adaptive Graphics. Every row is active camera tour ON except `world-lab-medium-static-fg60` (tour OFF). `world-lab-balanced-default-fg60` is the actual Balanced default with AG ON: `presetId:'balanced'`, 0 downgrades / 0 upgrades / 0 changes, stayed effective Medium.

| Scenario / phase | Settings | fps mean (ring fps) | Frame interval p50 / p95 / p99 / max ms | CPU frame mean ms | GPU timer mean ms (max) | Calls | Triangles | JS heap mean MB | Working set mean MB | GPU estimate MB |
|---|---|---:|---|---:|---:|---:|---:|---:|---:|---:|
| `solo-h01-low-fg30` / active | low 30/22 adaptive AG-off | 30.00 (30.06) | 33.4 / 34.2 / 34.4 / 49.8 | 3.02 | 3.50 (4.42) | 98.5 | 1,681,062 | 107.6 | 1,882.8 | 310.18 |
| `solo-h01-high-fg60` / active | high 60/22 adaptive AG-off | 59.85 (59.95) | 16.7 / 17.2 / 17.4 / 17.8 | 2.41 | 5.65 (6.88) | 180.0 | 3,334,878 | 107.8 | 1,893.5 | 326.21 |
| `world-lab-low-fg30` / active | low 30/22 adaptive AG-off | 29.92 (29.98) | 33.4 / 34.1 / 34.5 / 66.7 | 7.53 | 5.05 (30.74) | 1,101.2 | 3,138,362 | 148.5 | 2,565.6 | 454.82 |
| `world-lab-low-fg60` / active | low 60/22 adaptive AG-off | **58.97 (58.97)** | 16.7 / 16.8 / 17.2 / **83.4** | 8.06 | 5.10 (30.41) | 1,101.7 | 3,139,112 | 157.4 | 2,555.9 | 454.84 |
| **`world-lab-medium-fg60` / active — PRIMARY max-world row** | medium 60/22 adaptive AG-off | **59.88 (59.95)** | 16.7 / 16.8 / 17.0 / 17.1 | **8.05** | **5.60 (13.67)** | **1,157.3** | **3,225,542** | **154.4** | **2,523.7** | **458.84** |
| `world-lab-medium-static-fg60` / active (tour OFF) | medium 60/22 adaptive AG-off | 59.82 (59.95) | 16.7 / 16.8 / 16.9 / 17.0 | 7.12 | 5.30 (11.22) | 1,157.8 | 3,221,076 | 152.4 | 2,523.2 | 458.85 |
| `world-lab-balanced-default-fg60` / active (Balanced default, AG ON) | medium 60/22 adaptive AG-on | 59.83 (59.95) | 16.7 / 16.8 / 16.9 / 17.0 | 6.98 | 5.31 (10.84) | 1,156.8 | 3,230,100 | 154.5 | 2,517.7 | 458.84 |
| `world-lab-high-fg30` / active | high 30/22 adaptive AG-off | 29.90 (29.97) | 33.3 / 34.1 / 34.4 / 34.4 | 7.71 | 5.50 (8.86) | 1,159.5 | 3,250,260 | 162.4 | 2,570.1 | 470.86 |
| `world-lab-high-fg60` / active | high 60/22 adaptive AG-off | 59.86 (59.95) | 16.7 / 16.8 / 16.9 / 16.9 | 7.04 | 5.40 (11.43) | 1,159.0 | 3,257,316 | 153.9 | 2,576.8 | 470.86 |

World rows report `world:{mode:'connected-4-habitat', habitats:4, tiles:36, creatures:4, visibleChunks:36}`; tour moved target 0.717–0.718 m with `minVisible:36`. Solo rows report `world:{mode:'solo', habitats:1, tiles:9, creatures:0, visibleChunks:9}`; tour moved 0.717–0.718 m with `minVisible:9`. Heap/working set are short-window observations, not leak conclusions.

### 3.2 Real foreground → unfocused → focus return / Constant policy phases

Real OS foreground transfer by the shell's helper window; main window stayed visible. Every unfocused phase reported page `activity:{hidden:false, focused:false, mode:'unfocused'}` and Electron `visible:true, minimized:false, focused:false`. Each phase is a separate measured window after its own 4.5 s warm-up.

| Scenario / phase | Settings | fps mean (ring fps) | Frame interval p50 / p95 / p99 / max ms | CPU frame mean ms | GPU timer mean ms (max) | Calls | Triangles | JS heap mean MB | Working set mean MB | GPU estimate MB |
|---|---|---:|---|---:|---:|---:|---:|---:|---:|---:|
| `solo-h01-medium-focus-cycle` / active 1 | medium 60/22 adaptive AG-off | 59.82 (59.96) | 16.7 / 17.4 / 17.5 / 17.6 | 2.38 | 4.68 (5.57) | 180.0 | 3,291,642 | 106.5 | 1,854.5 | 314.20 |
| `solo-h01-medium-focus-cycle` / unfocused (target 22) | medium 60/22 adaptive AG-off | **21.88 (21.98)** | 49.8 / 50.7 / 50.9 / 51.1 | 2.74 | 5.11 (6.57) | 197.5 | 3,296,038 | 108.0 | 1,948.0 | 314.20 |
| `solo-h01-medium-focus-cycle` / active 2 (return) | medium 60/22 adaptive AG-off | 59.80 (59.95) | 16.7 / 17.3 / 17.5 / 17.7 | 2.39 | 4.75 (5.59) | 199.3 | 3,299,374 | 110.4 | 1,897.4 | 314.21 |
| `world-lab-medium-focus-cycle` / active 1 | medium 60/22 adaptive AG-off | 59.82 (59.95) | 16.7 / 16.8 / 16.9 / 17.0 | 7.09 | 5.32 (11.53) | 1,156.8 | 3,230,228 | 152.3 | 2,524.5 | 458.84 |
| `world-lab-medium-focus-cycle` / unfocused (target 22) | medium 60/22 adaptive AG-off | **21.83 (22.01)** | 49.9 / 50.7 / 50.9 / 51.1 | 7.55 | 5.36 (9.20) | 1,154.3 | 3,215,044 | 157.5 | 2,625.9 | 458.84 |
| `world-lab-medium-focus-cycle` / active 2 (return) | medium 60/22 adaptive AG-off | 59.82 (59.95) | 16.7 / 16.8 / 16.9 / 17.0 | 7.02 | 5.31 (7.82) | 1,175.8 | 3,239,224 | 158.0 | 2,599.1 | 458.92 |
| `world-lab-medium-constant-unfocused` / active 1 | medium 60/60 constant AG-off | **59.13 (58.97)** | 16.7 / 16.8 / 16.9 / **83.4** | 7.53 | 5.78 (83.39) | 1,157.7 | 3,224,596 | 155.7 | 2,524.5 | 458.84 |
| `world-lab-medium-constant-unfocused` / unfocused (target 60) | medium 60/60 constant AG-off | **59.83 (59.95)** | 16.7 / 16.8 / 16.9 / 16.9 | 7.04 | 5.31 (8.76) | 1,158.3 | 3,211,062 | 156.8 | 2,627.4 | 458.84 |

**Raw policy evidence:** unfocused Adaptive rows: `mode:'unfocused', effectiveFps:22, reason:'Unfocused, Adaptive policy: 22 FPS background limit'`; focus return restored `mode:'focused', effectiveFps:60`. Unfocused Constant row: `mode:'unfocused', effectiveFps:60, configuredUnfocusedFps:60, reason:'Unfocused, Constant policy: keeps the focused 60 FPS limit'`. Adaptive Graphics state on controlled rows: `enabled:false`, 0 changes/downgrades/upgrades.

### 3.3 Findings that must not be smoothed over

- **Primary timing held:** `world-lab-medium-fg60` reported **59.88 fps mean / 59.95 ring fps**, clean pacing p99 17.0 ms, max 17.1 ms; 1 Hz fps samples `[59, 60, 60, 59.9, 60, 60, 60, 60, 59.9, 60]` (leading 59 is boundary sample). Final two seconds showed higher CPU/GPU (CPU 8.43 → 9.70 ms, GPU 6.25 → 6.70 ms) than earlier ~7.0–7.4 / ~5.3–5.4 ms, but no dropped-frame sample. `world-lab-high-fg60` held **59.86 / 59.95**, max interval 16.9 ms. High@30, Low@30 and Medium focus-cycle phases held caps within measurement resolution. Solo Medium active/unfocused/return and solo High@60 held their targets.
- **Actual 60-FPS misses:** `world-lab-low-fg60` averaged **58.97 fps** (ring 58.97) against 60. 1 Hz samples `[58, 59.9, 60, 56, 60, 59.9]`; whole-ring worst interval **83.4 ms**, while p99 was 17.2 ms and CPU/GPU means 8.06/5.10 ms. This is a real measured shortfall in this 6 s row, consistent with an isolated late hitch rather than sustained sub-60 cadence; cause not isolated and the row is **not waived**. `world-lab-medium-constant-unfocused` active phase 1 also averaged **59.13 fps** (ring 58.97; p99 16.9 ms, max **83.4 ms**, last 1 Hz sample 56 fps) against 60; its unfocused phase held **59.83 / 59.95** at the Constant 60 limit. Clean rows are not a guarantee against occasional hitches.
- **Smaller jitter in rows that still met cap:** `solo-h01-low-fg30` had one CPU ring max 56.7 ms but held 30.00 fps; `world-lab-low-fg30` had interval max 66.7 ms and per-second GPU max 30.74 ms but averaged 29.92 (ring 29.98) against 30. No outlier was deleted; all means/percentiles/maxima are shown.
- **Unfocused limiting works in these runs:** real blur under Adaptive background moved both Medium worlds from ~59.8 fps to **21.88 (solo) / 21.83 (world)** fps (ring 21.98 / 22.01) at effective target 22, then focus return restored ~59.8 fps. Under Constant, visible-but-unfocused world kept **59.83 mean / 59.95 ring** at effective target 60. Only a short single sequence; not a power/long-duration background test.
- **Balanced default AG ON:** quiet 6 s row stayed `balanced`, effective Medium, 59.83/59.95 fps, 0 downgrades/upgrades/changes. No CPU-contention pressure/recovery or adaptive transition test was rerun fresh; historical adaptive results are not restated as fresh.
- **Tour vs static control (Medium world):** tour ON primary 59.88 fps / CPU 8.05 / GPU 5.60 ms; tour OFF static 59.82 / 7.12 / 5.30 ms. Both ~60 with 36 visible tiles; no material tour penalty shown in this short comparison, no equivalence test claimed.

## 4. Measured bottleneck from fresh diagnostics/probes

### 4.1 Probe launches (read-only; not timing rows)

`probe-solo-h01-medium-fg60` and `probe-world-lab-medium-fg60` each used playwright-core to launch Electron with controlled Medium/60/22 adaptive-background, AG-off, tour, autumn 16.2 h for an 8 s selftest and polled `window.pb.world.runtimeProbe()` at ≥1.5 s intervals. Both exit 0, **9 snapshots** each, **0 console errors / 0 page errors**. Raw `raw/probes/<id>/runtime-probes.json` and `selftest-report.json` (probe-run report is provenance only). Latest snapshots: solo elapsed 20,152 ms, world elapsed 21,451 ms. The page's 1 Hz stats at those snapshots were solo fps 60 / frame CPU 2.312 ms / GPU 4.443 ms, world fps 60 / 7.305 ms / 5.941 ms, shown only to identify state.

| Probe latest snapshot | World | Camera/adaptive state | Renderer-reported calls / triangles | Geometries / textures / programs | JS heap (page stats) |
|---|---|---|---:|---:|---:|
| solo H01 Medium | `{mode:'solo', habitats:1, tiles:9, props:18, waters:1, creatures:0}`, 9 visible chunks | orthographic habitat profile, yaw 45°, pitch 33°, visibleTiles 9/9, target ≈(0.070,0,0.331), viewHeight 8.833, zoom 1.0. Adaptive `overviewActive:false`, lod0 18 / lod1 0 / lod2 0, shadowCasters 76, shadowsAllowed true, particleScale 0.75, vegetationScale 1. | 180 / 3,292,442 | 93 / 12 / 26 | 194.3 MB |
| World Lab Medium | `{mode:'connected', habitats:4, tiles:36, props:182, waters:10, creatures:4}`, forest-glade + moonbell-springs + sakura-retreat + autumn-hollow; 36 visible chunks | orthographic world profile, yaw 45°, pitch 33°, visibleTiles 36/36, target ≈(3.585,0,2.912), viewHeight 18.967, zoom 0.466. Adaptive `overviewActive:true`, `overviewReason:'world-profile'`, lod0 19 / lod1 163 / lod2 0, shadowCasters 0, shadowsAllowed false, particleScale 0.225, vegetationScale 0.18; simulation high 2 / reduced 2 / dormant 0. | 1,158 / 3,224,162 | 519 / 21 / 39 | 160.2 MB |

### 4.2 `renderBreakdown` — where the geometry goes (fresh existing world diagnostics)

Counts read from visible mesh buffers in `world.runtimeProbe()` breakdown: main-pass triangles/drawCalls, shadow-eligible caster triangles separately, cached up to 4 s in page. Renderer-reported totals are shown separately because `renderer.info` counts issued draw calls/triangles including shadow draws. Small main+shadow vs renderer differences are snapshot/rounding effects.

| Group | Solo main tris | Solo shadow tris | Solo main draw calls | World main tris | World shadow tris | World main draw calls |
|---|---:|---:|---:|---:|---:|---:|
| terrain (tiles, water, seams) | 21,298 | 15,500 | 29 | 124,930 | 0 | 118 |
| **props** | **1,534,992** | **1,534,992** | **57** | **2,922,282** | **0** | **864** |
| ground scatter | 181,584 | 0 | 4 | 31,272 | 0 | 12 |
| creatures | 0 | 0 | 0 | 49,104 | 39,680 | 68 |
| all other groups (precipitation, surface, particles, emotes, ambient, etc.) | 3,276 | 1,748 | 17 | 40,550 | 15,612 | 50 |
| **Diagnostics total (main / shadow-eligible)** | **1,741,150** | **1,552,240** | **107** | **3,168,138** | **55,292** | **1,112** |
| **Renderer-reported total for comparison** | **3,292,442** | — | **180** | **3,224,162** | — | **1,158** |

**Fresh attribution:**

- **World Lab Medium (36 tiles) — props dominate both calls and triangles.** Props account for **864 main-pass draw calls of 1,112 (77.7%)** and **2,922,282 main-pass triangles of 3,168,138 (92.2%)**. Against the larger renderer-reported totals they are still ~90.6% of 3,224,162 triangles and 864 of 1,158 calls (~74.6%). Props are un-instanced here (`864 meshes, 864 calls, instances:0`) and still carry ~2.92M triangles even though overview adaptive state applied `lod0:19, lod1:163, lod2:0`, `shadowCasters:0`, `shadowsAllowed:false`. Terrain is only 124,930 main tris (3.9%), creatures 49,104 (1.6%), scatter 31,272 (1.0%). Shadow/scenery tuning alone cannot meet call/triangle budgets while single-mesh prop geometry remains. Fresh Medium world CPU frame mean **8.05 ms** vs solo **~2.4 ms**, GPU timer **5.60 ms** vs **~4.7 ms**, consistent with ~6.4× draw-call and ~5.7× main-triangle scale from solo to 36 tiles; frame totals are not decomposed per subsystem beyond the groups here.
- **Solo H01 (9 tiles) — prop triangles also dominate through shadow redraw.** Props are 57 main-pass meshes/calls of 107 main-pass calls (53.3% of main-pass calls) and 1,534,992 of 1,741,150 main-pass triangles (88.1%). All 57 prop meshes also cast shadows, so the same 1,534,992 triangles appear again as shadow triangles: prop contribution **3,069,984 of ~3.293M renderer triangles (~93%)** (main+shadow ≈ renderer-reported). Terrain 21,298 main tris (1.2%), scatter 181,584 (10.4%) are secondary. The solo overview has only 18 placed prop objects and zero creatures yet still reports 180 renderer calls / 3.292M triangles at Medium — very heavy per-prop meshes plus shadow redraw make even the small world expensive.
- **Fresh data confirms the prior root cause:** single-mesh prop geometry still dominates counted triangles/draw calls; existing LOD1 state in overview changes visibility/shadow tier, not to authored lower-poly prop meshes (probe still counts 864 prop meshes / 2.922M prop triangles while `lod1:163`). No optimisation, quality reduction or budget waiver is claimed.

### 4.3 GPU-resource estimate — fresh `runtimeProbe().gpuEstimate` (JS-side, not VRAM)

| Component | Solo probe MB | World probe MB |
|---|---:|---:|
| geometry buffers | 49.93 | 130.52 |
| instance buffers | 0.25 | 0.31 |
| material textures (RGBA8 + 4/3 mip allowance) | 256.01 | 320.02 |
| shadow depth map | 4.00 | 4.00 |
| environment PMREM estimate | 4.00 | 4.00 |
| **estimated total** | **314.20** | **458.85** |
| unique geometries / materials / textures | 93 / 56 / 3 | 518 / 188 / 6 |
| instanced meshes | 19 | 36 |

This existing estimate (`src/render/gpuBudget.ts`) sums unique BufferGeometry attribute/index bytes + InstancedMesh buffers + material texture RGBA8 mip estimates + shadow depth + PMREM. It is **not a driver VRAM query** and excludes driver overhead, shader program storage, padding/compression differences and transient render targets. Textures alone are ~81.5% of the solo estimate (256.01/314.20 MB) and ~69.7% of world (320.02/458.85 MB); world geometry is second (130.52 MB, ~28.4%). World 458.85 MB is nearly identical to historical 458.85 MB JS-side estimate; do not equate with VRAM. Per-row diagnostic estimates: primary 458.84; world Low 454.82–454.84; world High 470.86; solo 310.18–326.21 MB.

**Working-set context (primary World Lab Medium):** shell process series mean **2,523.67 MB** (range 2,511.7–2,550.0 MB over 10 samples); final by-type Browser 164.7 MB, **GPU process 1,544.8 MB**, Utility 57.5 MB, Tab/JS **756.9 MB** (sum 2,523.9 MB). JS heap mean only 154.4 MB (last 153.2 MB; fluctuated with GC). The working-set sum is therefore dominated by Electron GPU process and renderer/tab allocations, not JS heap; it is process working set, not VRAM or private bytes. Solo Medium active mean ~1,854.5 MB, JS heap mean 106.5 MB. Short rows are not a leak-growth study.

## 5. Provisional budget status — primary max-world row (fresh)

Provisional targets restated from `docs/production/PERFORMANCE/README.md` / BL-0022; not owner-accepted targets and not waived. Row `world-lab-medium-fg60`: 36 tiles, four habitats, Medium budget, focused 60, active tour, 10 s measured.

| Metric | Provisional target | Fresh measured | Status for this row |
|---|---:|---:|---|
| Frame rate | 60 fps | 59.88 fps mean / 59.95 ring | Target held in this clean primary row (target not guarantee; not exactly 60.00) |
| Renderer CPU frame | ≤ 5 ms | **8.05 ms** ring mean (result per-second mean 7.54 ms; see raw for ring p95/max) | **Not met** (~1.6× target) |
| GPU timer | ≤ 10 ms | **5.60 ms** mean, worst per-second max 13.67 ms | Met on mean in this row; max sample exceeded 10 |
| Draw calls | ≤ 150 | **1,157.3** | **Not met** (~7.7× target) |
| Triangles | ≤ 300,000 | **3,225,542** | **Not met** (~10.8× target) |
| Working set / RAM | ≤ 600 MB | **2,523.7 MB** | **Not met** (~4.2× target) |
| GPU-resource estimate | ≤ 256 MB | **458.84 MB** (JS-side estimate, not VRAM) | **Not met** (~1.8× target) |

**Verdict:** fresh data shows 60 FPS can be held on this machine in the clean primary Medium and High rows, but structural budgets remain far from met: calls/triangles (prop-geometry bound), working set and GPU estimate exceed provisional limits; renderer CPU frame exceeds 5 ms. World Low/Medium/High rows all report ~1,101–1,160 calls, ~3.14–3.26M triangles, ~2.52–2.58 GB working set, ~455–471 MB GPU estimate and ~7.0–8.1 ms ring CPU frame means, so none meets call/tri/RAM/estimate/CPU targets. Solo Medium is lighter on CPU/GPU (~2.4 / ~4.7 ms) but still reports 180 calls, ~3.29M tris, ~1.85 GB working set, ~314 MB estimate, missing calls/tris/RAM/estimate. BL-0022 / G09 remain open; these are remeasurement evidence, not acceptance of trade-offs.

## 6. Historical context — NOT fresh and not a controlled A/B

Historical column copied from prior tracked user-graphics run (2026-12-15, `reports/user-graphics/raw/m-medium-60/report.json`, `reports/user-graphics/PERFORMANCE.md`), an earlier `dist/` with its own staging/conditions. Shown only for scale. Fresh column is this run's primary row.

| Metric (World Lab, Medium @60, active tour, foreground) | Historical 2026-12-15 user-graphics raw (not fresh) | Fresh 2026-12-16 `world-lab-medium-fg60` |
|---|---:|---:|
| fps mean (ring fps) | 59.78 (59.94) | 59.88 (59.95) |
| CPU frame ring mean ms | 10.61 | 8.05 |
| GPU timer mean ms | 10.915 (10.91 reported) | 5.60 |
| Draw calls mean | 1,186.5 | 1,157.3 |
| Triangles last | 3,370,214 | 3,225,542 |
| JS heap mean MB | 135.57 | 154.4 |
| Working set mean MB | 2,457.15 | 2,523.67 |
| GPU resource estimate MB (JS-side) | 458.85 | 458.84 |

Historical user-graphics 6 s matrix rows reported Low@30 29.98 fps, Low@60 59.80, Medium@60 59.78 and **High@60 58.10 (shortfall)**. Fresh rows measured Low@30 29.92, Low@60 58.97 (one late hitch), Medium@60 59.88, **High@60 59.86 (held)**. Descriptively, fresh CPU/GPU timer means are lower and geometry counts modestly lower on same recorded CPU/GPU ids, display and Electron/Chromium versions, while working set is slightly higher and JS heap differs (GC-timing sensitive). Builds/dates/runs differ and there was no alternating controlled A/B, so **no speedup attribution, regression claim or historical retraction is made**; old caveats stay historical and fresh structural budget status in §5 stands on its own. Older world-scalability figures quoted in `docs/production/PERFORMANCE/README.md` (e.g. ~58.86 fps / 12.10 ms CPU / 11.64 ms GPU / 1,189.9 calls / 3.37M tris / 2,501.6 MB) are likewise historical, not restated as fresh.

## 7. Unavailable / not measured in this bounded run

- **Not full R08 B01–B07 matrix.** Only 12 scenarios / 17 phase rows in §3 were run. Other quality×cap combinations (Low@15/22, Medium@15/22/30, High@15/22 etc.), additional focus transitions, preset cycles, adaptive pressure/recovery, longer variance windows and other locations were not rerun. Absence is not a pass.
- **No packaged portable `.exe`, installer or released candidate built/launched.** All timings are Electron 45.7.0 dev runtime on existing `dist/` with `--no-sandbox` Low-integrity temp staging due Windows session workaround. No claim about packaged startup, code-signing, installer overhead or a later rebuilt `dist/`.
- **No measured VRAM/GPU memory.** WebGL/Three exposes no driver VRAM query here; `gpuResourceEstimateMB` is only the JS-side resource-byte estimate, not VRAM. Working set includes shared pages and is not VRAM.
- **No power, energy, battery, temperature, fan or electrical measurement.** No power meter/OS energy telemetry used; no battery/wattage/power-target claim. Shell CPU percent is only auxiliary Electron percent-of-one-core counter, not energy.
- **No long soak, leak or endurance evidence.** Phases are 6–10 s (~20–43 s process lifetime including warm-up/startup); no 15 min/1 h/3 h/8 h/24 h session, no multi-hour memory/GPU-resource plateau, crash-recovery or thermal-throttling study. No fresh idle/ambient/eco-cadence, hidden/minimized, rain/snow/weather stress or economy-invariance FPS test; all rows are foreground or real-blur unfocused active rendering.
- **Adaptive Graphics only observed quiet:** Balanced-default AG-on row made zero changes; no external CPU contention (`--cpu-load`) or pressure/recovery fresh run.
- **Single hardware/display/session:** one Windows machine (Ryzen AI 7 350 / Radeon 860M, 16 logical CPUs, 31.1 GB), 1080p-class display DPR 1 / reported 60 Hz, one 460×430 window, one ambient desktop workload (normal background apps; other workstreams active on repo though each Electron run used isolated profiles). No HiDPI, other refresh rate, other GPU/driver or GPU switching. Short runs are hitch-sensitive, as two ~83.4 ms rows show.
- **No controlled A/B, no acceptance.** Historical comparison descriptive only. Nobody approved budgets, quality reductions or release; G09/G10/R08 remain unqualified/open; no visual quality change was made.

## 8. Evidence index

- New script `tools/evidence/r08-performance.mjs` (syntax-checked and fully executed as above; never builds, never writes `dist/`, `src/`, `content/`, `electron/` or `package.json`; records dist before/after hashes).
- `reports/production/r08-performance/summary.json`: label `fresh-r08`, 12 measured scenarios / 17 phase results, 2 measured probes, environment, methodology, full dist key assets, unchanged check. `dist-provenance-before.json`: all 253 `dist/` files with bytes, mtime, SHA-256.
- Raw per scenario `reports/production/r08-performance/raw/<id>/`: `report.json` (full Electron selftest: every 1 Hz `series`, `process.series`, `performance` diagnostics, camera/tour/adaptive/world, policy, process by type), `run-meta.json` (exit code, elapsed, exact `launchedArgs`, screenshots), `electron-stdout.log`, `electron-stderr-filtered.log` (all empty after cache-noise filtering for the 12 runs), `shots/` (active/unfocused PNG captures, 15 files total). IDs: `solo-h01-low-fg30`, `solo-h01-medium-focus-cycle`, `solo-h01-high-fg60`, `world-lab-low-fg30`, `world-lab-low-fg60`, `world-lab-medium-fg60`, `world-lab-medium-focus-cycle`, `world-lab-medium-static-fg60`, `world-lab-balanced-default-fg60`, `world-lab-high-fg30`, `world-lab-high-fg60`, `world-lab-medium-constant-unfocused`.
- Raw per probe `reports/production/r08-performance/raw/probes/<id>/`: `runtime-probes.json` (9 full snapshots each), `selftest-report.json` (provenance), `shots/`. IDs `probe-solo-h01-medium-fg60`, `probe-world-lab-medium-fg60`.
- No commit, no source/content/package/dist edit, no real player profile/save touched, no third-party plugin/skill installed, no approval claimed.