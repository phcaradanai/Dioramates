# Measured performance — User-Controlled Graphics & Power (2026-12-15)

All numbers below are from the **real Electron desktop runtime** (Electron 45.7.0 dev runtime on built `dist/`) unless marked Studio. Raw evidence: `reports/user-graphics/raw/<scenario>/report.json`, aggregate `user-graphics-summary.json`, visual screenshots `visual/`.

## Conditions / hardware / runtime configuration

| Item | Recorded value |
|---|---|
| Runtime | Electron **45.7.0 dev runtime** on built `dist/` (`node_modules/electron/dist/electron.exe .`); **not** a packaged portable `.exe`. Chromium 156.0.8078.129, Node 24.23.0. |
| Launch flags | `--selftest=<seconds> --world=lab --view=world --tiers=user --phases=… --weather=autumn --hour=16.2 --tour` (+ scenario `--perf=<json>`, `--persist-settings`, `--ui-test`, `--cpu-load=8 --cpu-load-seconds=28` for the adaptive pressure scenario). **`--no-sandbox`** was required in this session (see limitations); raw outputs were staged in a dedicated Low-integrity directory. |
| Machine | Windows 10.0.26300 x64; AMD Ryzen AI 7 350 w/ Radeon 860M; 16 logical CPUs; 31.1 GB RAM. Electron GPU info lists adapters vendor/device IDs 4098:4372, 5140:140, 4130:6128 (basic info; `active:false` in the basic payload); the actual WebGL renderer is the ANGLE/D3D11 path used by the desktop page. |
| Display / DPR | 1920×1080 work area, scale factor 1 (DPR 1); no HiDPI/other-refresh-rate display available in this session. |
| Desktop window | 460×430 CSS px (default medium); effective backing pixels vary by user budget: Low 345×323 (pixel ratio 0.75), Medium 414×387 (0.90), High 460×430 (1.00); Adaptive steps use the effective budget's ratio. |
| World / camera | Four connected production habitats, **36 tiles**, 6×6 world (`--world=lab`, `--view=world`), 4 creatures, autumn 16.2 h (rain 17 h, snow 16 h); orthographic fixed yaw 45° / pitch 33°, profile `world`, 36 visible chunks. Continuous camera tour moved target 0.717–0.718 m (x range 3.349–4.303, z 2.490–3.168) with all 36 chunks visible in every matrix row. |
| Measurement | Page reports rendered-frame statistics each second: `fps` = rendered frames per wall second; `frameMs` = CPU time to run world update + render submission; `gpuMs` = GPU timer query mean per second where the driver exposes `EXT_disjoint_timer_query_webgl2` (not inferred from CPU); interval percentiles = rendered-frame pacing measured from rAF timestamps; process working set = sum of Electron process working sets sampled each second by the harness. Warm-up/compile seconds are discarded via `restartMeasurement()` at the measurement boundary. Matrix rows measured 6 s each; rows ran sequentially on one isolated shared test profile (not the player profile). |

## 1. Twelve-combination matrix — 3 qualities × 4 focused FPS limits

Settings per row: `adaptiveGraphics:false` (so the requested budget is measured unchanged), background policy `adaptive`, unfocused 22, focused cap = row; camera focused, tour on. **FPS caps are targets, not guarantees.** Values are averages across the 1 Hz page reports; interval percentiles are over the whole measured rendered-frame ring.

| Quality | Cap | Graph. measured fps | Page mean fps | Effective cap | Interval p50 / p95 / p99 (ms) | CPU frame mean (ms) | GPU timer mean (ms) | Draw calls | Triangles | JS heap mean (MB) | Working set mean (MB) | Tour moved / min tiles |
|---|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|---|
| Low | 15 | **14.90** | 14.99 | 15 | 66.7 / 69.5 / 70.4 | 21.47 | 14.52 | 1,131 | 3,283,436 | 142.0 | 2,507.9 | 0.717 m / 36 |
| Low | 22 | **22.03** | 22.01 | 22 | 50.0 / 50.9 / 52.2 | 22.72 | 15.14 | 1,132 | 3,284,918 | 143.7 | 2,497.7 | 0.717 m / 36 |
| Low | 30 | **29.98** | 29.98 | 30 | 33.4 / 34.2 / 35.5 | 14.85 | 11.92 | 1,131 | 3,284,018 | 151.0 | 2,510.7 | 0.717 m / 36 |
| Low | 60 | **59.80** | 59.95 | 60 | 16.7 / 17.2 / 17.3 | 12.85 | 9.57 | 1,131 | 3,286,064 | 150.3 | 2,511.2 | 0.717 m / 36 |
| Medium | 15 | **14.88** | 14.99 | 15 | 66.7 / 69.3 / 71.1 | 27.32 | 17.13 | 1,187 | 3,362,848 | 134.4 | 2,442.2 | 0.718 m / 36 |
| Medium | 22 | **21.93** | 22.00 | 22 | 49.9 / 51.0 / 51.3 | 24.97 | 16.68 | 1,184 | 3,361,712 | 137.5 | 2,445.0 | 0.718 m / 36 |
| Medium | 30 | **29.92** | 29.98 | 30 | 33.3 / 34.2 / 35.6 | 17.80 | 14.14 | 1,186 | 3,364,862 | 138.5 | 2,461.1 | 0.718 m / 36 |
| Medium | 60 | **59.78** | 59.94 | 60 | 16.7 / 17.4 / 18.6 | 10.61 | 10.91 | 1,187 | 3,370,214 | 135.6 | 2,457.2 | 0.717 m / 36 |
| High | 15 | **14.88** | 14.99 | 15 | 66.6 / 69.1 / 70.1 | 27.80 | 17.07 | 1,188 | 3,388,912 | 154.0 | 2,513.7 | 0.717 m / 36 |
| High | 22 | **21.93** | 21.99 | 22 | 49.9 / 51.0 / 53.1 | 22.76 | 15.74 | 1,188 | 3,389,264 | 136.0 | 2,491.8 | 0.717 m / 36 |
| High | 30 | **29.83** | 29.98 | 30 | 33.4 / 34.1 / 35.1 | 17.30 | 12.88 | 1,187 | 3,388,736 | 170.4 | 2,535.0 | 0.717 m / 36 |
| High | 60 | **58.10** | 57.54 | 60 | 16.7 / 17.8 / 33.4 | 13.29 | 10.96 | 1,187 | 3,390,660 | 145.4 | 2,526.2 | 0.717 m / 36 |

**Budget actually applied** (from `performance.effectiveBudget` each row): pixel ratio Low 0.75 / Medium 0.90 / High 1.00; Low `shadows:false` (512 map size recorded, 0 prop casters, overview shadows false), Medium `shadows:true` 1024 px map / 160 prop caster budget, High `shadows:true` 2048 px map / 4096 caster budget; vegetation 0.55/0.80/1.00; particles 0.50/0.75/1.00; effects 0.50/0.75/1.00; water 0.50/0.80/1.00; LOD1-below 30/24/22 px; hide-below 18/14/12 px; hysteresis 4/3/3 px; overview vegetation fraction 0.14/0.18/0.22; overview particle fraction 0.25/0.30/0.35. AO/post are `false` in all presets (unavailable under the orthographic camera); shadows are off during the full-world overview for every preset (`overviewShadows:false`), which is the context of this table.

**Reading the table.** 15 / 22 / 30 rows hold their caps within measurement noise. Low cost is lower than Medium/High as intended: 1,131 vs ~1,187 calls, ~3.284M vs ~3.37M tris, 0.75 vs 0.90/1.00 pixel ratio, no dynamic shadow pass. Medium vs High differs mainly in render scale (0.90 vs 1.00), shadow map (1024 vs 2048) and scatter/particle/effect density; in the overview with shadows off both issue ~1,187 calls. High@60 is **58.10 fps** (page mean 57.54; one 33.4 ms p99 interval) — a small shortfall against the 60 FPS target, not a PASS at 60.00. CPU frame is highest at low caps because each rendered update carries a larger elapsed step and more physics/AI catch-up per frame (still real-time correct); GPU timer mean rises at lower caps as large per-frame steps alternate with idle gaps; these are per-frame costs, not total energy measurements. Working set ≈2.44–2.54 GB and 3.28–3.39M triangles remain dominated by the single-mesh prop geometry; these presets do not meet the prior milestone's ≤150 calls / ≤300k tris / ≤600 MB provisional budgets and do not claim to.

## 2. Focus / unfocused background policies (real Electron `win.on('focus'|'blur')`)

A small helper Electron window received real OS foreground focus for the unfocused phases — the main window stayed **visible**, `win.isFocused()` was false and the page received real `blur` + `pb:window-activity {focused:false}`; no synthetic activity messages were sent. Camera tour on in all three; 36 visible chunks in every phase.

| Scenario | Settings | Phase | Effective cap | Measured fps (page mean) | Effective background limit | Mode / Electron focus |
|---|---|---|---:|---:|---:|---|
| focus-transitions | Medium, focused 60, unfocused 22, Adaptive, Adaptive Graphics off | focused | 60 | **59.63** (59.96) | 22 | focused · true |
| | | unfocused | 22 | **21.87** (22.05) | 22 | unfocused · false; visible=true, minimized=false |
| | | focused again | 60 | **59.63** (59.95) | 22 | focused · true |
| constant-unfocused | Medium, focused 60, unfocused **15 (inert)**, Constant, Adaptive Graphics off | focused | 60 | **59.73** (59.95) | 60 | focused · true |
| | | unfocused | 60 | **59.75** (59.96) | 60 | unfocused · false; visible=true |
| adaptive-background-30 | High, focused 60, unfocused 30, Adaptive, Adaptive Graphics off | focused | 60 | **59.67** (59.96) | 30 | focused · true |
| | | unfocused | 30 | **29.67** (29.98) | 30 | unfocused · false; visible=true |
| | | focused again | 60 | **59.67** (59.97) | 30 | focused · true |

Raw policy reasons recorded in the reports: `Unfocused, Adaptive policy: 22 FPS background limit`, `Unfocused, Adaptive policy: 30 FPS background limit`, `Unfocused, Constant policy: keeps the focused 60 FPS limit`. The clamp case focused 15 / unfocused 60 → effective background 15 (`clampedToForeground:true`) was verified in real Studio (shared runtime) and unit tests; it was not a separate desktop Electron scenario. The UI disables the unfocused row under Constant with an explanation and displays the clamp note otherwise.

## 3. Hidden & minimized — real `win.hide()` / `win.minimize()`, 3.0 s each

No screenshot while hidden; probes read the live page. Shell `windowHidden:true`, page `document.hidden` stayed false (because `backgroundThrottling:false` keeps the world alive), `hiddenStateDuring: {pageHidden:false, windowHidden:true, active:true, timerRunning:true, focused:false}`. Presentation work is counted inside `PocketWorld.work` and on each creature (`animEvaluations`); **presentation steps, particle updates and animation evaluations were frozen across the hidden interval while logical-only steps and world time advanced**. The normal rAF loop did not run (no render frames reported while hidden).

| Phase | World time before → during (3 s) → after | Points | Presentation steps before → during → after | Particle updates before → during → after | Per-agent anim evaluations before → during → after (4 agents) | Logic-only steps before → during | Restore plan | Resumed |
|---|---|---|---|---|---|---|---|---|
| **Hidden** (`win.hide()` → `showInactive()`) | 3.5527 → 6.5527 → 8.4450 s (+3.0 s hidden) | 3 → 4 → 6 → 9 after; resumed 10 | 168 → **168** → 209 | 168 → **168** → 209 | 167 each → **167 each** → 208 each | 0 → 30 | `simulatedSeconds:3, missedSeconds:0.0273, reconcileSeconds:0.0273, droppedSeconds:0, steps:1` | 59.97 fps, focused, mode focused |
| **Minimized** (`win.minimize()` → `restore()`) | 11.7143 → 14.7143 → 16.6386 s (+3.0 s minimized) | 12 → 13 → 15 → 17 after; resumed 18 | 404 → **404** → 517 | 404 → **404** → 517 | 402 each → **402 each** → 515 each | 31 → 61 | `simulatedSeconds:3, missedSeconds:0.0313, reconcileSeconds:0.0313, droppedSeconds:0, steps:1` | 57.99 fps, focused |

Particle pool counts were also unchanged (hidden: alive 1→1; minimized: 96→96). Authoritative state (time, surface advance, weather, physics, AI, ledger ticks, player progression) continued through the logical-only fixed steps; the bounded reconciliation replayed only the missed wall-time delta (0.027–0.031 s) in one step, with `droppedSeconds:0`; rewards were not duplicated (points follow the ledger's elapsed-time ticks, and offline accrual uses its own `lastSeen` interval).

## 4. Restart persistence

| Launch | Requested / persisted | Booted settings (`performance.settings`) | Preset | Effective cap | Measured fps | `settings.json[performance]` |
|---|---|---|---|---:|---:|---|
| `persist-1-save` (`--persist-settings`, custom override) | High, focused 30, unfocused 15, Constant, Adaptive Graphics **off** | high / 30 / 15 / constant / false | custom | 30 | **29.75** (page 29.98) | `{graphicsQuality:"high", focusedFps:30, unfocusedFps:15, backgroundPolicy:"constant", adaptiveGraphics:false}` |
| `persist-2-reboot` (new process, same isolated profile, no `--perf`) | none — read from disk | **high / 30 / 15 / constant / false** | custom | 30 | **29.50** (page 29.65) | unchanged; camera fields also present from normal boot |

## 5. Adaptive Graphics — real pressure/recovery run

Scenario `adaptive-graphics-recovery`: requested **High, focused 60, Adaptive background, Adaptive Graphics On**, camera tour, 56 s measured. To create genuine frame-time pressure on this fast machine, the harness launched **8 external CPU-bound Node worker processes for 28 s** (separate processes, not Electron threads); Adaptive Graphics received only the real frame timings/CPU/GPU samples — no synthetic samples, no forced quality state. Quiet post-load CPU frame is ~7 ms; under contention it rose to 14–16 ms.

| Order | Page time (ms) | Change | Avg CPU (ms) | Avg GPU (ms) | Reason (abridged) | Δ previous change |
|---:|---:|---|---:|---:|---|---:|
| 1 | 18,030 | High → **Medium** | 14.4 | 13.8 | sustained pressure over 2000 ms: 14.4 ms CPU + 13.8 ms GPU (exceeded CPU 0.74× interval ratio) | — |
| 2 | 29,772 | Medium → **Low** | 16.4 | 13.9 | sustained pressure over 2000 ms: 16.4 ms CPU + 13.9 ms GPU, interval 17.1 ms vs 16.7 ms target | **11.74 s** ≥ 8 s cooldown |
| 3 | 47,886 | Low → **Medium** | 6.9 | 8.2 | resources recovered: 6.9 ms CPU + 8.2 ms GPU, interval 16.7 ms, calm 3 windows | 18.11 s |
| 4 | 56,026 | Medium → **High** | 7.6 | 6.4 | resources recovered: 7.6 ms CPU + 6.4 ms GPU, calm 3 windows | **8.14 s** ≥ cooldown |

Result: requested High (ceiling) throughout; effective sequence High→Medium→Low→Medium→High; **2 downgrades / 2 upgrades**; final effective High = requested; every change at least 8 s apart; recovery gradual (one step per calm streak); no over-ceiling step. Negative/other cases (`Off`, Low floor, Medium→Low only, GPU-only pressure, cadence-miss pressure, reset on manual change, oscillation guard) are covered by the 19 unit tests. Observation: at the Medium→Low transition the page recorded one 187 ms CPU / 80.7 ms GPU stall sample under load (6.1 s into the run); duplicate stale 1 Hz samples appear between 18–29 s in the raw series. The transition itself can hitch; no pixel-diff flicker sweep was performed and the adaptive controller does not reorder individual VFX — it reduces the budget groups described above. The dedicated real pressure run was High@60 with tour; under quiet conditions this hardware holds 60 FPS without needing a step-down.

## 6. Repeated preset changes (short leak stress)

17 preset changes in ~21 s (Eco→Balanced→Beautiful→Performance repeated; each click-equivalent applies all five settings; Adaptive Graphics on as presets define; scatter rebuilt on each vegetation change). Frame rate dipped during rebuilds (e.g. 33–55 fps samples; one 54 ms CPU outlier) — expected for a stress that changes budgets every 1.1 s; this is **not** a normal gameplay frame-rate measurement.

| Metric | Series | Interpretation |
|---|---|---|
| JS heap (MB) | 130.7 → 143.2 → 160.6 → 163.9 → 168.9 → 150.2 → 165.5 → 169.1 → 166.6 → 170.1 → 169.1 → 171.7 → 170.0 → 176.2 → 172.3 → 176.3 → 169.6 | Rises from a low baseline then plateaus around 165–176 MB with GC dips; not monotonic; final 169.6 MB vs pre-stress ~139.8–157.8 MB in the 1 Hz series |
| Shader programs | 35 → 61 → 64 → 65 → 64 → 66 → 66 → 67 → 66 → 67 → 67 → 68 → 67 → 67 → 67 → 68 → 67 | Plateaus at 67–68; no unbounded growth across 17 changes |
| Draw calls (1 Hz series) | 1,184, 1,182, 1,183, 1,130, 1,187, 1,188, 1,188, 1,132, 1,186, 1,186, 1,184, 1,187, 1,128, 1,185, 1,183, 1,188, 1,130 | Bounded by active quality/overview; no upward trend |
| Triangles | ~3.28M (Eco/Low) ↔ ~3.36–3.39M (Balanced/Beautiful/Performance) | Follows requested budgets |

This is a short 17-change stress (~4.25 cycles), **not** a multi-hour leak qualification. No unbounded growth observed in heap, programs or GPU-resource estimates during the run.

## 7. Weather & environmental continuity

| Scenario | Settings / weather | FPS (page mean) | Interval p50/p95/p99 (ms) | GPU mean (ms) | Calls | Surface state at end | Events counted | Tour |
|---|---|---:|---|---:|---:|---|---|---|
| weather-rain-30 | Medium, focused 30, Adaptive background, Adaptive Graphics off; rain 17 h; 7 s | **29.86** (29.98) | 33.4 / 33.5 / 33.5 | 6.22 | 1,149 | wetness **0.4288**, water 0.0485, leaves 0.0264, deformation 0.00163 | rainHits total **1,488** (soil 107, grass 368, stone 747, water 84, foliage 145, roof 33, creature 9), land 18, step 32, rest 1, grass 46, displaced 1 | 0.717 m / 36 tiles |
| weather-snow-15 | High, focused 15, Adaptive background, Adaptive Graphics off; snow 16 h; 7 s | **14.93** (14.99) | 66.7 / 66.8 / 66.9 | 6.00 | 1,137 | snow **0.1916**, wetness 0, leaves 0.0344, deformation 0.00111 | land 12, step 20, rest 1, grass 27, displaced 2; `rainHits` 0 / `powder` 0 (snow cover accumulated; the itemised snow-impact counter was not populated in this run) | 0.717 m / 36 tiles |

Every 1 s report during the 7 s windows remained at the cap (rain 29–30 fps; snow 14.5–15 fps); no frozen frames, no reset of surface state on activity changes. Only rain/snow at one cap each were measured (not every quality × FPS combination). Snow accumulation continues in real time; the event-counter gap for snow is reported as observed.

## 8. Studio World Lab (same runtime policy, uncapped authoring viewport)

`reports/user-graphics/studio/studio-report.json`, real Studio at 1440×1080 DPR1 through ego-browser; 4 habitats/36 tiles visible; 0 browser errors.

| Step | Preset / settings | Effective diagnostic cap | Studio actual (uncapped) | Effective budget | Calls / tris | GPU timer mean | JS heap |
|---|---|---:|---:|---|---|---:|---:|
| Four habitats, Balanced default | balanced / medium 60/22, Adaptive, On | 60 | 60.08 fps | pixel ratio 0.90, shadows 1024 | 1,257 / 3,340,704 | 10.88 ms | 277.9 MB |
| Click Beautiful | beautiful / high 30/22, Adaptive, On | 30 | 60.37 fps | pixel ratio 1.00, shadows 2048 | 1,258 / 3,359,908 | 9.08 ms | 275.1 MB |
| Manual focused 15, unfocused 60 | custom / high, Adaptive, On; effective background 15 (clamped), `clampedToForeground:true` | 15 | 60.48 fps | pixel ratio 1.00 | 1,257 / 3,377,790 | 8.72 ms | 182.9 MB |
| Constant, Adaptive Graphics Off | custom / high 15/60 Constant, Off; unfocused buttons disabled | 15 | 60.41 fps | pixel ratio 1.00 | 1,264 / 3,410,364 | 8.73 ms | 187.6 MB |
| Restore Defaults | balanced / medium 60/22, Adaptive, On | 60 | 60.10 fps | pixel ratio 0.90 | 1,263 / 3,399,530 | 8.16 ms | 177.5 MB |

Activity preview through the same policy: unfocused → mode `unfocused`, effective cap 15 (clamped from 60 by focused 15); hidden → mode `hidden`, effective cap 0. Studio rendering stays live (authoring viewport); preview only changes the shared policy state for inspection. Process working set is unavailable in Studio (desktop Electron shell only, shown as n/a); GPU resource estimate is shown as `gpuResourceEstimateMB` (459.2 MB Balanced 4-hab World Lab view; 27.8 MB after a solo scene reset in an earlier run) and is labelled **JS-side estimate, NOT measured GPU memory**. Export captured from the final Balanced 4-habitat state: `schema dioramates-world-scalability-lab/v1`, `world four-connected-production-habitats`, camera profile `world`, 36 visible tiles, `performanceSettings` medium/60/22/adaptive/true, `performancePolicy.effectiveFps 60`, embedded `performance` diagnostics and `performanceNote`; the legacy export `quality` field remains the authoring tier (`high`) while `performanceSettings` is authoritative for the user budget. 7 screenshots under `reports/user-graphics/studio/`.

## 9. Prior milestone reference (not a same-run A/B)

The prior world-scalability milestone (2026-12-15, packaged/H03-era runs) measured medium 36-tile overview at 58.86 fps / 12.10 ms CPU / 11.64 ms GPU / 1,189.9 calls / 3,372,908 tris / 2,501.6 MB working set with its old auto-tier scheduler. This addendum's Medium@60 run measured 59.78 fps / 10.61 ms CPU / 10.91 ms GPU / 1,187 calls / 3,370,214 tris / 2,457.2 MB working set. That is a useful sanity comparison (similar geometry/calls; slightly lower CPU/GPU/memory in this run), but the runs differ in runtime build, environment (`--no-sandbox`, Low-integrity staging), scheduler and settings; **no controlled A/B improvement claim is made**. The old provisional ≤150 calls / ≤300k tris / ≤600 MB budgets remain unmet; the structural prop-geometry optimisation remains the backlog.
