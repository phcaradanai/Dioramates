# Coral Lagoon (H04) — real Electron Desktop runtime evidence

Status: **measured, provisional art; not a new packaged build and not human art approval.**

- Runtime: Electron 45.7.0 development runtime on the freshly built production `dist/` from this worktree (`dist/desktop.html` mtime 2026-12-16 02:28:03 +07; `npm run build` exit 0). **Not** a newly packaged portable .exe.
- Helper: [`tools/evidence/coral-lagoon-desktop.mjs`](../../../tools/evidence/coral-lagoon-desktop.mjs) (new; no existing evidence tool, source, content, docs or asset was modified).
- Launch: `node_modules/electron/dist/electron.exe . --no-sandbox --selftest=8 --scene=<scene> --tiers=<high|medium|low> --phases=active --weather=clear --framing=diorama --out=<stage>/report.json --shots=<stage>/shots` with isolated `PB_USER_DATA=<stage>/profiles/<id>`. H03 adds `--hour=16.2`; H04 runs at its authored start hour. Focus-cycle adds `--tiers=user --phases=active,unfocused,active --perf={"graphicsQuality":"high","focusedFps":60,"unfocusedFps":22,"backgroundPolicy":"adaptive","adaptiveGraphics":false}`.
- Staging: `--no-sandbox` + dedicated Low-integrity staging under `C:/Users/phcar/Dioramates-recovery/20261216-0235-h04-desktop-stage` (same Windows-session workaround as `tools/evidence/user-graphics-suite.mjs`); raw outputs are copied into this folder by the normal-user runner. No real player profile, settings or save is read or written.
- Worktree fix: a fresh worktree lacks the untracked empty `approved/` directory; `electron/main.cjs` `watchContent()` calls `mkdirSync(approved)` at boot and threw EPERM under Low-integrity `--no-sandbox` before selftest. Created **empty** `approved/` (0 files, not in `git status`); helper preflights it if missing.
- Raw evidence: per-scenario `raw/<id>/report.json`, `electron-stdout.log`, `electron-stderr-filtered.log` and screenshots; easy-view copies under `screenshots/`; aggregate at [`coral-lagoon-desktop-summary.json`](coral-lagoon-desktop-summary.json).

## Measured results (window 460×430, DPR 1, default habitat framing, solo 9-tile scenes)

| Scenario | phase | target / measured | FPS | frameMs | p50 / p95 / p99 / max ms | GPU ms mean / max | sim / render ms | calls | triangles | JS heap MB | process mem MB | Electron CPU % |
|---|---|---:|---:|---:|---|---:|---|---:|---:|---:|---:|---:|
| H04 High focused | active | 60 / 59.94 | 59.95 | 2.87 | 2.80 / 3.66 / 4.77 / 9.50 | 2.687 / 6.49 | 0.38 / 2.49 | 416 | 968,478 | 104.04 | 1365.6 | 17.44 |
| H04 Medium focused | active | 60 / 59.96 | 59.96 | 2.84 | 2.76 / 3.66 / 4.24 / 5.00 | 2.110 / 6.22 | 0.38 / 2.46 | 416 | 968,434 | 102.79 | 1321.4 | 21.90 |
| H04 Low focused | active | 30 / 30.0 | 30.00 | 2.66 | 2.51 / 3.81 / 4.25 / 5.70 | 1.241 / 2.28 | 0.44 / 2.22 | 229 | 505,628 | 104.61 | 1330.9 | 6.72 |
| H04 High focus-cycle | active #1 | 60 / 59.94 | 59.63 | 2.79 | 2.73 / 3.53 / 4.40 / 6.10 | 2.521 / 3.50 | 0.45 / 2.34 | 416 | 968,478 | 101.13 | 1349.7 | 19.72 |
| H04 High focus-cycle | **unfocused** (real blur) | 22 / 22.01 | **21.67** | 2.93 | 2.93 / 3.87 / 4.17 / 5.10 | 2.736 / 3.57 | 0.54 / 2.39 | 416 | 968,478 | 103.03 | 1448.5 | 6.40 |
| H04 High focus-cycle | active #2 (refocus) | 60 / 59.96 | 59.63 | 2.65 | 2.63 / 3.20 / 3.53 / 3.90 | 2.470 / 3.46 | 0.31 / 2.34 | 416 | 968,478 | 102.87 | 1415.1 | 25.00 |
| H04 High cap-15 focused (Constant) | active | 15 / 14.94 | 14.94 | 2.66 | 2.56 / 3.86 / 3.86 / 4.60 | 2.893 / 4.31 | 0.57 / 2.09 | 416 | 968,478 | 96.00 | 1330.6 | 9.68 |
| H03 High focused | active | 60 / 59.94 | 59.96 | 3.81 | 3.56 / 5.58 / 9.71 / 13.50 | 1.831 / 6.41 | 0.55 / 3.26 | 591 | 856,250 | 66.81 | 959.9 | 23.72 |
| H03 Medium focused | active | 60 / 59.97 | 59.99 | 3.72 | 3.58 / 5.16 / 7.14 / 11.30 | 1.421 / 9.34 | 0.62 / 3.10 | 602.75 | 855,744 | 56.81 | 914.1 | 26.04 |
| H03 Low focused | active | 30 / 29.99 | 29.99 | 2.85 | 2.79 / 3.75 / 4.35 / 6.20 | 0.975 / 2.90 | 0.51 / 2.34 | 406.38 | 521,736 | 68.08 | 923.8 | 23.22 |

All runs: exit code 0, raw report produced, **0 collected runtime/page errors and 0 page problems**, filtered Electron stderr empty. FPS is VSync-coupled to the host display cadence (60 Hz for High/Medium, 30 target on Low); values near 60/30 are cadence-bound and not headroom claims. `frameMs` is page CPU update+render per rendered frame; `gpuMs` is the GPU timer-query mean (present for these runs); `process mem MB` is Electron process working set (app.getAppMetrics), not JS heap. `process.service.cpuPercent` is summed over Electron processes (100 = one core).

Scene/telemetry confirmation: H04 reports camera target [-0.3630, 0, -0.3630], viewHeight 10.223, visibleTiles 9, `world={mode:"solo",habitats:1,tiles:9}`, 45 LOD0 props at High/Medium, shadows allowed High/Medium and off at Low; H04 `surfaceEvents.rainHits` includes the new `sand` key; H03 reports target [0.5636, 0, -0.4317], viewHeight 10.275, 69 LOD0 props and non-zero autumn leaf cover, confirming the two scenes were actually selected from the shell. Both selftests report `creatures: 0` in `world` telemetry, matching the pre-existing H03 Desktop selftest baseline (the desktop selftest boots with its isolated default save). Shots were not visually reviewed by a human: H04 screenshot visibly shows the sand/turquoise-pool/palm/coral/pier lagoon, H03 shows the autumn trees; the pre-existing onboarding card overlays the centre of both captures.

## Focus / adaptive background check (H04 High)

With real user performance settings (High graphics, focused 60, unfocused 22, Adaptive background policy, Adaptive Graphics off), the built-in selftest's real OS focus theft produced: focused active 59.63 fps / target 60 (focused=true) → unfocused 21.67 fps / target 22 (focused=false, mode unfocused, CPU 6.4%) → refocused active 59.63 fps / target 60 (focused=true, CPU 25%). Calls/tris unchanged (416 / 968,478): the power policy changes cadence, not scene content. Adaptive Graphics auto-stepping under CPU pressure was not exercised in this time-boxed H04 run (existing `reports/user-graphics` has that reference on the four-habitat world). CPU contention note: the shared Windows desktop has long-running Chrome/background processes; a Studio evidence agent was finishing light telemetry/Vite work around the first runs. These are real-session measurements, not isolated-standardized benchmark numbers; no external CPU-load workers were used.

**Complete focused 15/22/30/60 cap coverage on H04:** additional `h04-high-cap15-focused` scenario (same helper, `--only=h04-high-cap15-focused`: `--tiers=user --phases=active --perf={"graphicsQuality":"high","focusedFps":15,"unfocusedFps":15,"backgroundPolicy":"constant","adaptiveGraphics":false}`) ran exit 0 in 21.1 s with zero errors/page problems: **14.94 fps** (target/effective cap 15, frameCap 15, power focused, Constant policy, focused=true), frameMs 2.66, p50 2.56, p95 3.86, p99 3.86, max 4.60 ms, gpuMs 2.893 (max 4.31), sim 0.57 / render 2.09 ms, calls 416, tris 968,478, heap 96.00 MB, process mem 1330.6 MB, CPU 9.68%. Raw: `raw/h04-high-cap15-focused/`; screenshot `screenshots/h04-high-cap15-focused--desktop-user-clear.png`. Summary contains all 8 scenarios after merging this run back into the 7-scenario aggregate.

## Maximum connected world — honest limitation

The existing `--world=lab` fixture (World Lab) is hard-wired to the four default habitats **forest, moonbell, sakura, autumn** (36 tiles) and does **not** include the fifth registered H04 Coral Lagoon scene. Adding H04 to that fixture requires source/content changes outside this evidence task's write scope, so it was not attempted; H04 Desktop evidence above is **solo 9-tile** only. For context only (not measured in this run), prior Desktop reports in this repo on the four-habitat / 36-tile world are:

- `reports/world-scalability/desktop/world-high-active-overview.json`: 58.49 fps, frameMs 11.95, p95 14.24 ms, gpuMs 11.553, calls 1192.63, tris 3,376,460.5, heap 230.15 MB, 36 visible tiles.
- `reports/world-scalability/desktop/world-medium-active-overview.json`: 58.86 fps, frameMs 12.10, p95 15.13 ms, gpuMs 11.637, calls 1189.9, tris 3,372,908.2, heap 135.84 MB.
- `reports/world-scalability/desktop/world-low-active-overview.json`: 28.94 fps, frameMs 18.32, p95 25.47 ms, gpuMs 14.302, calls 1203.86, tris 3,359,628.86, heap 232.23 MB.

The newer user-graphics matrix on the same four-habitat world is summarized in `reports/user-graphics/user-graphics-summary.json` / `reports/user-graphics/PERFORMANCE.md` (documented there with its own caveats: High@60 58.10 fps misses the 60 target, prop-geometry bound). **No H04-inclusive 36-tile Desktop measurement exists from this task.**

## Screenshots (460×430 PNG from Electron webContents.capturePage)

- `screenshots/h04-high-focused--desktop-high-clear.png` (also raw `raw/h04-high-focused/desktop-high-clear.png`)
- `screenshots/h04-medium-focused--desktop-medium-clear.png`
- `screenshots/h04-low-focused--desktop-low-clear.png`
- `screenshots/h04-high-focus-cycle--desktop-user-clear.png`, `screenshots/h04-high-focus-cycle--desktop-user-unfocused-clear.png`
- `screenshots/h04-high-cap15-focused--desktop-user-clear.png`
- `screenshots/h03-high-focused--desktop-high-clear.png`, `screenshots/h03-medium-focused--desktop-medium-clear.png`, `screenshots/h03-low-focused--desktop-low-clear.png`
- `screenshots/h04-high-focused-probe--desktop-high-clear.png` (first valid probe run, raw under `raw/h04-high-focused-probe/`)

All 8 matrix scenarios (7-scenario matrix plus the extra cap-15 run) and the probe: real Electron desktop page on built dist, isolated profile, zero reported errors. Earlier failed probe attempts (before the empty `approved/` directory preflight) produced no report and are not used as evidence.
