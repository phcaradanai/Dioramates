# World Camera & Scalability — measured performance and provisional-target scorecard

Evidence date: 2026-12-15 (+07). All numbers below come from the raw files in this folder; nothing is extrapolated or invented. **Provisional targets are not PASS claims**: a target is marked MET only where the measured value is inside the limit; everything else is recorded as NOT MET or UNPROVEN.

## Method

- **Desktop runtime:** real Electron 45.7.0 (Chromium 156.0.8078.129, Node 26.13.1 in the build toolchain) launched as `node_modules/electron/dist/electron.exe . --selftest=…` against the production `dist/` bundle, 460×430 CSS-px transparent corner window, 1920×1200 display @ scale 1. Each scenario used a **fresh isolated `PB_USER_DATA`** in the local recovery tree; the real player save/settings were never read or written. `--selftest=10` means 10 seconds of samples in the active phase (about 10 one-second reports); frame p50/p95/p99/max are computed in the page from per-frame CPU times (update+render), then summarised by the shell. `cpuPercent` is the sum of Electron processes' CPU usage (100 = one core); `memMB` is process working set from `app.getAppMetrics` (not JS heap, not GPU VRAM). `gpuMs` is the existing GPU timer query (`world.gpu`, enabled only in selftest); Studio runs have no GPU timer (`gpuMs: null`). Machine reported by Electron: AMD Ryzen AI 7 350 w/ Radeon 860M, 16 logical CPUs, 31.1 GB RAM, win32.
- **Raw desktop evidence:** `desktop/<scenario>.json` (written by Electron's own selftest), `desktop/<scenario>.log`, `desktop/screenshots/<scenario>/*.png` and `desktop/desktop-suite-summary.json`. The suite is reproducible with `node tools/evidence/world-desktop-suite.mjs --out reports/world-scalability/desktop --label electron-dev`.
- **Studio World Lab:** real Vite-served Studio at 1440×1080, DPR 1, GPU timer off; `node tools/evidence/world-lab-studio.mjs --port 5194 --out reports/world-scalability/studio --settle 4` drives actual DOM buttons and sends real CDP pointer drag / wheel events to the viewport canvas. Raw: `studio/studio-lab-report.json`, `studio/lab-export-benchmark.json`, `studio/lab-*.png`.
- **Build tested:** the branch `feat/world-camera-scalability` production build (`npm run build`). This is the Electron 45.7.0 dev runtime on the built `dist/`; **the final evidence run is not from a newly packaged portable `.exe`** (see KNOWN-LIMITATIONS).
- **Run-to-run variance:** measurements are short (7–10 s per scenario) and the machine was the only workload we controlled; a second run of several scenarios changed fps by a few percent (e.g. capped-30 measured 29.38 fps in a verification run and 25.54 fps in the final suite). Values are means over the run, not a guarantee. Eco-tier GPU timer readings were erratic (see below) and are not used to claim anything.

## Desktop results (final suite, 17/17 scenarios exited 0, no harness errors)

| Scenario (all 460×430, active unless noted) | Tier / phase | fps | CPU frame ms | p50 / p95 / p99 ms | GPU ms | Draw calls | Triangles | Working set MB | CPU % | Camera view (visible tiles) |
|---|---|---|---|---|---|---|---|---|---|
| Solo H03 Autumn Hollow, ortho (after) | medium / active | 59.95 | 7.82 | 7.98 / 10.06 / 11.14 | 4.67–4.69 | 802 | 1,038,724 | 892.4 | 6.85 | habitat (9) |
| **World 4 habitats, 36 tiles — overview** | medium / active | **58.86** | **12.10** | 11.63 / 15.13 / 31.51 | **11.64** | **1,189.9** | **3,372,908** | **2,501.6** | 9.03 | world (36/36) |
| World overview | high / active | 58.49 | 11.95 | 11.35 / 14.24 / 36.01 | 11.55 | 1,192.6 | 3,376,460 | 2,545.5 | 9.09 | world (36) |
| World overview | low / active | 28.94 | 18.32 | 16.43 / 25.47 / 49.36 | 14.30 | 1,203.9 | 3,359,629 | 2,507.9 | 6.50 | world (36) |
| World overview | eco / active | 38.46 | 14.18 | 12.60 / 18.97 / 42.73 | 2672.75 † | 786.3 | 2,866,667 | 2,504.6 | 7.29 | world (36) |
| Focus habitat `autumn-hollow` (effective overview guard ON) | medium / active | 58.63 | 11.52 | 10.87 / 15.00 / 31.73 | 10.95 | 1,085.8 | 3,269,184 | 2,524.4 | 8.67 | habitat (35) |
| Close profile around autumn focal area | medium / active | 58.97 | 9.34 | 8.91 / 12.90 / 16.19 | 9.99 | 574.3 | 2,347,436 | 2,519.8 | 7.50 | close (25) |
| Follow creature (`autumn-hollow:curlet-1`) | medium / active | 58.20 | 8.34 | 8.24 / 11.21 / 13.92 | 4.09 | 268.2 | 486,896 | 2,437.7 | 6.65 | close (10) |
| Rain 80 % (summer), overview | medium / active | 58.42 | 11.50 | 10.97 / 14.32 / 32.58 | 12.37 | 1,141.1 | 3,345,343 | 2,482.6 | 8.70 | world (36) |
| Snow 80 % (winter), overview | medium / active | 53.18 | 15.85 | 14.90 / 20.11 / 55.30 | 12.57 | 1,132.4 | 3,342,398 | 2,534.6 | 10.72 | world (36) |
| Ambient / idle phase (target 30) | medium / ambient | 29.68 | 18.19 | 17.59 / 26.94 / 29.92 | 15.91 | 1,132.9 | 3,291,375 | 2,438.9 | 6.82 | world (36) |
| Eco / background phase (target 15) | medium / eco | 14.33 | 25.42 | 22.86 / 66.24 / 66.24 | 17.54 | 1,194.6 | 3,371,972 | 2,458.9 | 4.35 | world (36) |
| User frame cap 30 (settings `frameCap=30`) | medium / active | 25.54 | 18.55 | 16.75 / 27.36 / 44.76 | 14.65 | 1,187.1 | 3,370,570 | 2,448.1 | 6.72 | world (36) |
| User frame cap 15 | medium / active | 14.38 | 25.32 | 22.44 / 54.58 / 54.58 | 16.78 | 1,206.9 | 3,375,116 | 2,442.6 | 4.46 | world (36) |
| Camera save launch (`--persist-settings`) | medium / active | 57.98 | 11.67 | 10.84 / 18.28 / 24.38 | 11.42 | 1,194.2 | 3,371,729 | 2,566.8 | 8.46 | world (36) |
| Camera restore — second launch, no `--view` | medium / active | 60.00 | 11.16 | 11.05 / 14.17 / 18.33 | 11.55 | 1,192.0 | 3,370,309 | 2,485.6 | 8.79 | world (36), target (3.826, 3.073), H 18.733 |

† Eco-tier GPU-timer outlier: individual seconds in eco runs have repeatedly produced implausible timer-query means (earlier H03 eco also had a 1.27 s GPU outlier; this branch's selftest runs measured eco GPU means of 135 ms, 1,048 ms and 2,673 ms on different launches). The eco GPU figure is **not a credible steady-state GPU time** and is not used for any verdict; eco fps/frame CPU are still reported. The GPU timer is known to be affected by tier switching / outlier queries; a clean per-frame timer evaluation is backlog.

**Hidden/restored (real `win.hide()` → 3 s → `win.showInactive()`):** during hidden, `document.visibilityState` stays `visible` because Electron runs with `backgroundThrottling:false`; the new shell→page `pb:window-hidden` signal reports `windowHidden:true, active:true, timerRunning:true`. World time advanced with the hidden tick while hidden (before 44.07 s → after 3 s 47.17 s, then 49.05 s after ~1.9 s visible), while rendered-frame reports stopped. Points rose 48 → 49 → 51 → 53 across the interval (ledger ticks continue; no duplicate reward tick was observed). Restoration plan: `simulatedSeconds 3.0`, `missedSeconds 0.0924`, `reconcileSeconds 0.0924`, `droppedSeconds 0`, `steps 1` — i.e. the timer drift was replayed in one bounded 0.5 s batch, not a giant catch-up. `visibilityDuring:"visible"` is expected and is the reason the explicit shell signal was added; see FIX-2 in the main report. Raw: `desktop/world-medium-hidden-restore.json`.

**Camera save/restore:** launch 1 wrote `settings.json` in the isolated profile with `cameraRev:4, framing:"diorama", zoom:0.472, cameraState:{version:1,x:3.826,z:3.073,viewHeight:18.733}`. Launch 2 (same profile, **no `--view`, no `--framing`**) booted to camera profile `world`, target `(3.826, 3.073)`, view height `18.733` — `restoreMatchesPersisted: true` (tolerance 0.01 m). Raw: `desktop/camera-save-world.json`, `desktop/camera-restore-next-boot.json`, summary `restoreMatchesPersisted`.

## Provisional-target scorecard (36-tile, 4-habitat world, medium, active, world overview)

Targets are the Game Owner's provisional numbers recorded in Bible chapter 16; they are **not** pass/fail gates that may be silently relaxed.

| Target (provisional) | Measured (desktop, medium, active, overview) | Verdict |
|---|---|---|
| ≤ 150 draw calls | **1,189.9** (Studio high ~1,254–1,285; focus habitat ~1,086) | **NOT MET** — ~8× over. Props alone account for 892 calls. |
| ≤ 300,000 triangles | **3,372,908** rendered (3,373k; 3.42M in the pre-optimization smoke) | **NOT MET** — ~11× over. Props = 3.06M tris before any draw reduction. |
| 60 fps active target | **58.86 fps** medium overview; 58.49 high; solo H03 59.95; focus 58.63; rain 58.42; snow 53.18; follow creature 58.20 | **NOT MET strictly** for the 36-tile world (≈−2 %); snow is −11 %. Solo and several views are within measurement noise of 60 but still <60. |
| ≤ 5 ms CPU frame | **7.82 ms** solo H03 (renderer CPU frame mean); **12.10 ms** world overview medium; **8.34–11.95 ms** other views | **NOT MET** — 1.6–2.4× over. |
| ≤ 10 ms GPU | **11.64 ms** world overview medium (timer query); solo H03 **4.67–4.69 ms** passes; follow creature **4.09 ms** passes; close 9.99 ms near; focus habitat 10.95 ms | **NOT MET** for the 36-tile overview; solo/follow views pass. |
| ≤ 600 MB RAM | **2,501.6 MB** working set (medium overview); solo H03 **892.4 MB** | **NOT MET** — 4.2× / 1.5× over. (Process working set; not VRAM.) |
| ≤ 256 MB *estimated* GPU memory | **471.22 MB** JS-side estimate for Studio high / desktop medium-class scene: geometry 130.69 + textures 320.02 + env 4.0 + instance 0.51 + shadow 16.0 MB. Desktop medium has a 2,048² shadow map and the same texture set; `runtimeProbe().gpuEstimate` is the only intended source and is **not** derived from `renderer.info`. Studio high has GTAO off under orthographic (no AO render targets). Desktop timer/label says "estimated", never measured VRAM. | **NOT MET** (estimate) — ~1.8× over. It is an estimate, not a measured VRAM value. |

**Sub-scenario checks that pass or are close:** solo H03 medium GPU 4.67 ms ≤ 10 ms; follow-creature medium GPU 4.09 ms and CPU frame 8.34 ms (CPU still >5); close view GPU 9.99 ms ≤ 10 ms (CPU 9.34 >5); ambient 29.68 fps vs 30 target (−1.1 %, not met strictly); eco 14.33 vs 15 (−4.5 %); frame cap 15 → 14.38 fps (−4.1 %); frame cap 30 → 25.54 fps in final run, 29.38 fps in the separate verification run (target 30; inconsistent, not claimed met). **No provisional headline target (calls, tris, CPU, GPU overview, RAM, GPU estimate, 60 fps 36-tile) is met.** The honest verdict for the 36-tile world at medium is RED on the provisional budgets; functional/adaptive behaviour is validated, as recorded in ACCEPTANCE.md.

## Where the cost is — measured breakdown and what optimization changed

`PocketWorld.runtimeProbe().renderBreakdown` walks visible mesh buffers; cached 4 s. Studio high world overview (post-optimization; from `studio/studio-lab-report.json`):

| Group | Main-pass triangles | Shadow triangles | Draw calls |
|---|---|---|---|
| **Props** | **3,058,738** | 0 | **892** |
| Terrain (tiles, water, seams) | 123,754 | 0 | 118 |
| Ground scatter | 45,320 | 0 | 13 |
| Creatures (4) | 49,104 | 39,680 | 68 |
| Sky | 23,234 | 0 | 14 |
| Ambient life | 8,448 | 5,280 | 36 |
| Other | 720 | 0 | 60 |
| Particles / precipitation / surface / emotes | 104–776 | 0–268 | 2–7 |
| **Total counted (breakdown)** | **3,310,198** | 45,228 | 1,210 |

The prop group is 92 % of main-pass triangles and 74 % of draw calls. That is the measured bottleneck; the optimization was aimed there.

1. **Effective overview by visible coverage (FIX-3).** The World Camera's profile label alone was not enough for a connected 2×2 world: a habitat-fit orthographic framing sees 34–35 of 36 chunks (and close views can see 26). Studio high focus `autumn-hollow` before the fix rendered **1,948 calls / 6.30M tris at 58 fps / 14.8 ms** (screenshot label observed; the shadow pass drew 2.92M of those triangles). `AdaptiveRuntime` now applies the overview budget when the tight-visible chunk count ≥ `camera.world.worldMinVisible` (22), not only when `profile === 'world'`. After the fix, Studio high focus autumn is **1,127 calls / 3.24M tris / 60.5 fps / 11.67 ms**, and the creature-follow close-up (19 visible tiles, below threshold) keeps full shadowed quality: 1,157 calls / 2.11M tris / 60.75 fps / 10.09 ms, close view 25 tiles uses the overview budget (574 calls / 2.35M tris / 58.97 fps / 9.34 ms desktop medium, GPU 9.99 ms). Raw before/after log snapshots are kept in the local recovery tree; the pre-fix Studio report was overwritten by the final run, so the before figure is the observed screenshot/label and the recorded step dump from that run, not a second retained JSON.
2. **World-overview prop thresholds and scatter fraction.** `adaptive.overview` is now `lod1BelowPx 24, hideBelowPx 14, hysteresisPx 3, vegetationScale 0.18, particleScale 0.3` (was 11 / 5 / 2.5 / 0.3 / 0.4); defaults in the schema and `DEFAULT_CONFIG` match. Ground-scatter triangles in overview fell from **76,400 → 45,320** and particles/ambient counts are trimmed. The explicit world overview improved only marginally: pre-optimization smoke (medium, 8 s) **58.6 fps / 11.38 ms CPU frame / 12.18 ms GPU / 1,193 calls / 3,415,905 tris / 2,498 MB** → final overview **58.86 fps / 12.10 ms / 11.64 ms GPU / 1,189.9 calls / 3,372,908 tris / 2,501.6 MB**. That is ~−1.3 % triangles, −0.3 % calls, GPU within run noise, CPU slightly worse (noise). **This is a weak optimization and is reported as such.**
3. **Why the LOD is weak (measured limitation).** Props are single-mesh GLB assemblies; there is no authored lower-detail mesh. `LOD1` currently only removes directional-shadow casting, and overview already turns shadows off globally, so LOD1 changes no geometry in overview. Only `LOD2` (hidden low-importance decor below 14 px) removes geometry; trees (importance 4) and identity/interactive props (importance 3) are never hidden. Final medium overview LOD counts: 21 LOD0, 168 LOD1, 0 LOD2 (new initial decisions; the Studio export at a slightly different sampling moment shows 36/153/0). To approach ≤150 calls / ≤300k tris the world needs authored LOD/impostor/merged overview proxies or instanced batching of prop parts — not a threshold tweak. This is backlog, explicitly not claimed solved.
4. **What already works well:** chunk culling + per-habitat scatter; creature-follow close-up (268 calls / 487k tris / 4.09 ms GPU / 58.2 fps) and solo H03 (802 calls / 1.04M tris / 4.69 ms GPU / 892 MB) are materially lighter than the world overview; turning the camera toward one creature drops the measured workload by ~7× triangles vs the 36-tile overview. Weather rain adds only ~5 % triangles/calls vs clear overview; snow is visually heavy but the frame cost is CPU-side weather/surface updates (15.85 ms vs 12.10 ms) rather than extra triangles.

## Power policy, caps and hidden behaviour — what was actually exercised

| Check | Target / policy | Measured | Verdict |
|---|---|---|---|
| Active, medium overview | 60 (mode) ∩ 60 (tier) = 60 | 58.86 fps | Below target; see scorecard. |
| Ambient / idle, medium overview | min(30 mode, 30 tier) = 30 | 29.68 fps, CPU frame 18.19 ms | 29.68 < 30 → **not met strictly**; −1.1 %, close. Policy target reported by page: 30. |
| Eco, medium overview | min(15 mode, 15 tier) = 15 | 14.33 fps, CPU frame 25.42 ms, CPU% 4.35 (lowest of the suite) | 14.33 < 15 → **not met strictly**; −4.5 %. CPU usage is clearly reduced. |
| User frame cap 30 (selftest override through `settings.frameCap`) | active target 30 | **25.54 fps** final suite; **29.38 fps** in a separate verification run with the same code | Cap is applied (page reported `frameCap:30, powerTargetFps:30`; uncapped medium overview is 58.9). Mean misses 30 and is variable; **not claimed met**. |
| User frame cap 15 | active target 15 | **14.38 fps**, CPU% 4.46, page `frameCap:15, powerTargetFps:15` | −4.1 %; not met strictly, but cap clearly engaged vs ~59 uncapped. |
| Low tier active | tier low `fpsActive:30` | 28.94 fps | −3.5 %; pre-existing low-tier shortfall (H03 baseline low 29.90). Not fixed. |
| Eco tier active | tier eco `fpsActive:30` | 38.46 fps reported; CPU frame 14.18 ms; GPU timer unreliable | Page-reported mean exceeds the computed target; not used to claim a pass. Eco remains visually/behaviourally acceptable but its timing instrumentation is suspect and the tier was already known weak on GPU. |
| Hidden / restored | fps 0 while hidden; hiddenSimHz 2; bounded reconciliation | Real `win.hide()`: windowHidden true, no rendered stats, world time advanced 3.0 s hidden, plan simulated 3.0 / missed 0.0924 / reconcile 0.0924 / dropped 0 / steps 1; points 48→53; restored and visible again. | **Functional PASS** (mechanism verified). No frame renders are measured while hidden because the page loop is suspended; this is proven by state (`timerRunning:true`, `rAF` stopped, `report()` cadence absent) not by a GPU counter. |

Notes: `powerModeForPhase` maps legacy selftest `idle → ambient`, `background → eco`; the ambient/eco/cap scenarios force the phase rather than waiting 20 s/120 s of wall-clock idling. The actual wall-clock classifier (`classifyPowerMode`) is covered by pure tests; end-to-end idle-to-ambient-after-20 s wall clock is not separately timed here. `autoQuality` is disabled in selftest so tier is controlled. User frame-cap chips exist in the player Settings sheet (`frameLimitChoices`); final runtime tests set the same cap through the selftest override, not by clicking the chip. The Electron shell ignores persisted settings in selftest unless `--persist-settings` is passed (used only for the two camera-persistence launches on an isolated profile).

## Estimated GPU memory (not measured VRAM)

`src/render/gpuBudget.ts` sums unique `BufferGeometry` attribute/index bytes, `InstancedMesh` matrix/colour buffers, material textures as RGBA8 + mip chain (using their declared image sizes), one directional shadow depth map at the tier's map size, and a 256² PMREM environment estimate when `scene.environment` is present. It never reads `renderer.info.memory` and never presents the result as a driver VRAM measurement.

| Studio high world overview (probe) | MB |
|---|---|
| Geometry buffers (653 unique geometries) | 130.69 |
| Instanced buffers (39 instanced meshes) | 0.51 |
| Material textures (6 unique textures; RGBA8 + mip estimate) | 320.02 |
| Environment PMREM estimate | 4.00 |
| Shadow depth estimate (2,048² × 4 B; shadows are off in overview but counted when enabled) | 16.00 |
| **Estimated total** | **471.22 MB** vs provisional ≤256 MB → **NOT MET (estimate)** |

Solo H03 in Studio high uses the same texture/geometry estimate (~471 MB) because the estimate is dominated by the shared 2K texture set (≈320 MB) across the four habitats' unique GLBs; it is an estimate with stated caveats (driver overhead, alignment, shader storage, float/compressed format differences excluded).

## Baseline (before this milestone) and before/after

Baseline is from `main` @ `e77c1ea4` (H03 packaged portable, perspective `PerspectiveCamera(24°)`, old orbit/rig, no adaptive LOD, no world composition, no power policy). Raw baseline: `main:reports/autumn-hollow/desktop/selftest-h03-final-package-medium.json` and `main:reports/autumn-hollow/desktop/selftest-h03-autumn-tiers.json`; old Studio/day captures from `main:reports/autumn-hollow/studio-shots/`. See BASELINE.md for the full baseline table and what changed.

| Desktop, medium, active, clear daylight — solo Autumn Hollow | Before (main H03, packaged, perspective) | After (this branch, Electron dev on dist, orthographic) | Change |
|---|---|---|---|
| fps | 59.84 (final package) / 59.8 (tiers run) | 59.95 | ≈ same, both just under 60 |
| CPU frame mean ms | 5.39 (final package) / 5.95 (tiers) | 7.82 | **+2.4 ms vs final package** (new camera/adaptive code adds CPU work) |
| CPU frame p95 ms | 6.54 / 8.95 | 10.06 | higher |
| GPU timer ms | 4.903 / 3.561 | 4.67–4.69 | slightly lower / within noise |
| Draw calls | 804.4 / 786 | 802 | ≈ same |
| Triangles | 1,049,482 / 1,051,066 | 1,038,724 | −1.2 % |
| Working set MB | 907.5 / 936.8 | 892.4 | −1.7 % |
| CPU % (sum processes) | 5.03 / 5.35 | 6.85 | higher |
| Camera | Perspective 24° FOV, rig framing/zoom, orbit drag/zoom reclaim | Orthographic fixed yaw 45°/pitch 33°, free pan/cursor zoom, directional shadow focus, GTAO skipped under ortho | intentional change; see VISUAL-REVIEW.md |

No pre-existing 4-habitat baseline exists: before this branch the world was one 3×3 habitat loaded at a time (four selectable scenes); the 36-tile composition, chunk/habitat runtime, World Camera and adaptive runtime are new. The honest "before" for 36 tiles at medium is therefore the closest previous scale point (H02's heavier habitat: 59.80 fps / 5.87 ms CPU / 6.186 ms GPU / 767.5 calls / 2.005M tris / 1,222.5 MB) plus the measured pre-optimization orthographic overlay in this branch. The new 4-habitat world is **3.2× the triangles and 2.0× the working set** of that heaviest prior single habitat and does not meet the provisional 36-tile budgets.

## Studio Lab tier samples (same Sakura-focused 4-habitat view, ~1 s each, GPU timer off)

| Tier | fps | p50 / p95 / p99 ms | calls | tris | estimated GPU MB | JS heap MB | scatter × | particles × |
|---|---|---|---|---|---|---|---|---|
| eco | 58.7 | 10.79 / 15.94 / 15.94 | 801 | 2,950,955 | 455.20 | 182.4 | 0.18 | 0.15 |
| low | 60.4 | 9.23 / 10.21 / 10.21 | 863 | 3,002,947 | 459.21 | 185.9 | 0.18 | 0.225 |
| medium | 60.3 | 10.34 / 11.54 / 11.54 | 867 | 3,042,276 | 471.23 | 183.6 | 0.18 | 0.3 |
| high | 60.5 | 10.11 / 11.69 / 11.69 | 869 | 3,066,410 | 471.23 | 182.0 | 0.18 | 0.3 |

These are Studio (1440×1080, GPU timer off) single-second samples for UI comparison; use the Desktop table for acceptance. Tier differences in the 36-tile overview are small — the scene is prop-geometry-bound, not fill-bound at these settings.

## Sustained 180-second soak (real Electron, medium, active, world overview, autumn clear 16.2 h)

Raw: `desktop/soak-world-medium-180s.json`, log `desktop/soak-world-medium-180s.log`; isolated fresh profile `soak-180`; same 460×430 window, `--world=lab --tiers=medium --phases=active --weather=autumn --hour=16.2 --view=world --selftest=180`.

| Samples | fps | CPU frame mean | p50 / p95 / p99 / max ms | GPU mean / max ms | Draw calls | Triangles | Working set MB | CPU % | JS heap MB |
|---|---|---|---|---|---|---|---|---|
| 180 one-second reports | **59.26** | 12.91 | 12.73 / 15.75 / 18.46 / **146.0** | 11.54 / 147.15 | 1,187.77 | 3,380,307 | 2,412.4 | 10.47 | 144.16 |

Reading: over three minutes the steady-state CPU frame p50/p95/p99 stay in a narrow 12.7–18.5 ms band and the world holds ~59.3 fps active, close to the 10 s overview run (58.86 fps / 12.10 ms / p99 31.51 ms, where the shorter sample caught more tail). One 146 ms frame outlier (and a corresponding 147 ms GPU-max sample) is captured by the `max` fields; the mean is not concealed by it. Working set at the end (2,412 MB) is in the same band as the short runs (2,438–2,567 MB across scenarios) and JS heap 144 MB; this is a 180 s active soak with a single fixed camera and **not** a multi-hour leak study, and per-second memory history/heap snapshots were not retained. It does not establish that there is no slow leak. Camera target remained `(3.826, 3.073)` / profile world throughout. No pan/weather/quality cycling soak was run.
