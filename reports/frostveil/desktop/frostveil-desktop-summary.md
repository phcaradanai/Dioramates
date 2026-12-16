# Frostveil Village (H05) — real Electron Desktop runtime evidence

Generated: 2026-12-16T00:47:50.918Z (summary refreshed after raw-report recovery; scenario rows come from raw reports)
Runtime: Electron dev runtime on built dist/ (node_modules/electron/dist/electron.exe + dist/); NOT a packaged portable exe
Launch workaround: --no-sandbox (environment workaround; see header and tools/evidence/coral-lagoon-desktop.mjs)
dist/desktop.html mtime: 2026-12-16T00:39:27.810Z
Stage directory: `C:\Users\phcar\AppData\Local\Temp\pb-frostveil-desktop-stage`

All numbers below are copied programmatically from the measured raw reports by `tools/evidence/frostveil-desktop.mjs`; raw JSON and screenshots are in `raw/` and `screenshots/`.

## Desktop scenarios

| Scenario | Phase | Target | FPS | Frame ms | p95 ms | GPU ms | Calls | Triangles | Working set MB | JS heap MB | Flags |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| h05-high-active | active | 60 | 59.98 | 6.8 | 9.09 | 7.331 | 383 | 1154082 | 1351.4 | 107.79 | exit 0; errors 0; pageProblems 0 |
| h05-medium-active | active | 60 | 59.99 | 6.74 | 9.53 | 6.619 | 383 | 1150626 | 1313 | 106.38 | exit 0; errors 0; pageProblems 0 |
| h05-low-active | active | 30 | 30 | 3.11 | 4.45 | 2.161 | 204 | 581536 | 1323.6 | 86.14 | exit 0; errors 0; pageProblems 0 |
| h05-high-cap30 | active | 30 | 29.94 | 4.8 | 6.49 | 6.793 | 383 | 1154082 | 1333.2 | 106.4 | exit 0; errors 0; pageProblems 0 |
| h05-medium-cap15 | active | 15 | 14.93 | 5.21 | 7.33 | 6.172 | 383 | 1150626 | 1313.4 | 106.42 | exit 0; errors 0; pageProblems 0 |
| h05-high-focus-cycle | active | 60 | 54.97 | 4.81 | 7.63 | 10.799 | 383 | 1154082 | 1350.4 | 84.8 | exit 0; errors 0; pageProblems 0 |
| h05-high-focus-cycle | unfocused | 22 | 21.83 | 5.23 | 8.57 | 7.861 | 383 | 1154082 | 1427.6 | 82.63 | exit 0; errors 0; pageProblems 0 |
| h05-high-focus-cycle | active | 60 | 59.63 | 4.01 | 5.67 | 6.678 | 383 | 1154082 | 1387.7 | 86.93 | exit 0; errors 0; pageProblems 0 |
| h05-dusk-hearth | active | 60 | 59.92 | 4.47 | 6.26 | 8.606 | 384 | 1154082 | 1352.6 | 105.77 | exit 0; errors 0; pageProblems 0 |
| h05-night-hearth | active | 60 | 59.95 | 4.94 | 7.15 | 8.5 | 384 | 1154082 | 1355.7 | 107.91 | exit 0; errors 0; pageProblems 0 |
| h05-high-snow | active | 60 | 59.97 | 5.49 | 7.8 | 9.759 | 383.25 | 1166882 | 1369.6 | 106.41 | exit 0; errors 0; pageProblems 0 |
| world-lab-high-36 | active | 60 | 58.85 | 11.88 | 14.7 | 10.999 | 1187.88 | 3400194 | 2525.3 | 150.94 | exit 0; errors 0; pageProblems 0 |
| world-lab-medium-36 | active | 60 | 58.82 | 12.22 | 14.44 | 11.295 | 1190.88 | 3389218 | 2507.1 | 150.54 | exit 0; errors 0; pageProblems 0 |
| world-lab-low-36 | active | 30 | 20.37 | 14.95 | 19.93 | 73.329 | 1140.67 | 3289512 | 2505.8 | 156.4 | exit 0; errors 0; pageProblems 0 |

## Scenario notes

- **h05-high-active** (20.8s, exit 0): Frostveil Village solo (9 tiles), High graphics via legacy tier mapping (focused 60 / unfocused 60 / Constant / Adaptive Graphics off), authored winter startHour 15.8 and opening snow preview 0.5, default diorama framing, 460x430 DPR1.
  - Screenshots: `screenshots/h05-high-active--desktop-high.png`
- **h05-medium-active** (raw recovered, exit 0): Frostveil Village solo, Medium graphics, same authored winter/snow opening and framing as h05-high-active.
  - Screenshots: `screenshots/h05-medium-active--desktop-medium.png`
- **h05-low-active** (raw recovered, exit 0): Frostveil Village solo, Low graphics via legacy tier mapping (Low graphics / 30 focused / 30 unfocused / Constant / Adaptive Graphics off), same authored winter/snow opening and framing.
  - Screenshots: `screenshots/h05-low-active--desktop-low.png`
- **h05-high-cap30** (raw recovered, exit 0): Frostveil High graphics through real user performance settings with focused FPS cap 30, Constant background policy, Adaptive Graphics off; authored winter/snow opening retained.
  - Screenshots: `screenshots/h05-high-cap30--desktop-user.png`
- **h05-medium-cap15** (raw recovered, exit 0): Frostveil Medium graphics with user focused FPS cap 15, Constant background policy, Adaptive Graphics off; authored winter/snow opening retained.
  - Screenshots: `screenshots/h05-medium-cap15--desktop-user.png`
- **h05-high-focus-cycle** (37.4s, exit 0): Frostveil High graphics via real user performance settings: focused 60 / unfocused 24, Adaptive background policy, Adaptive Graphics off. Built-in selftest sends real OS focus to a visible probe window for the unfocused phase then returns focus (active -> unfocused -> active).
  - Screenshots: `screenshots/h05-high-focus-cycle--desktop-user-unfocused.png`, `screenshots/h05-high-focus-cycle--desktop-user.png`
- **h05-dusk-hearth** (23s, exit 0): Dusk lighting at 19.4 h, High graphics, authored winter opening and snow preview 0.5; intended to show the warm hearth glow, embers and smoke against dusk.
  - Screenshots: `screenshots/h05-dusk-hearth--desktop-high.png`
- **h05-night-hearth** (23.2s, exit 0): Evening/night lighting at 21.2 h, High graphics, authored winter opening and snow preview 0.5; intended to show the warm hearth glow and frozen lake at night.
  - Screenshots: `screenshots/h05-night-hearth--desktop-high.png`
- **h05-high-snow** (23.4s, exit 0): Explicit Desktop preview override --weather=snow: winter season preview, snow intensity 1.0 (legacy non-perf path pre-settles 43 s of world updates, so the ground mantle is established before sampling), High graphics.
  - Screenshots: `screenshots/h05-high-snow--desktop-high-snow.png`
- **world-lab-high-36** (25.4s, exit 0): Existing max supported connected fixture via Electron --world=lab = forest-glade + moonbell-springs + sakura-retreat + autumn-hollow (4 habitats, 36 tiles). It does NOT include H05; --weather=clear and --framing=diorama match prior world evidence. High graphics.
  - Screenshots: `screenshots/world-lab-high-36--desktop-high-clear.png`
- **world-lab-medium-36** (25.5s, exit 0): Existing max supported 36-tile World Lab fixture (forest, moonbell, sakura, autumn; no H05), clear preview, Medium graphics.
  - Screenshots: `screenshots/world-lab-medium-36--desktop-medium-clear.png`
- **world-lab-low-36** (25.6s, exit 0): Existing max supported 36-tile World Lab fixture (forest, moonbell, sakura, autumn; no H05), clear preview, Low graphics.
  - Screenshots: `screenshots/world-lab-low-36--desktop-low-clear.png`

## Same-run reference context (H04 / H03, prior evidence, not re-measured here)

| Reference | FPS | Frame ms | GPU ms | Calls | Triangles | Working set MB | Source |
|---|---:|---:|---:|---:|---:|---:|---|
| h04-high-focused | 59.95 | 2.87 | 2.687 | 416 | 968478 | 1365.6 | reports/coral-lagoon/desktop/coral-lagoon-desktop-summary.json |
| h04-medium-focused | 59.96 | 2.84 | 2.11 | 416 | 968434 | 1321.4 | reports/coral-lagoon/desktop/coral-lagoon-desktop-summary.json |
| h04-low-focused | 30 | 2.66 | 1.241 | 229 | 505628 | 1330.9 | reports/coral-lagoon/desktop/coral-lagoon-desktop-summary.json |
| h04-high-focus-cycle | 59.63 | 2.79 | 2.521 | 416 | 968478 | 1349.7 | reports/coral-lagoon/desktop/coral-lagoon-desktop-summary.json |
| h04-high-cap15-focused | 14.94 | 2.66 | 2.893 | 416 | 968478 | 1330.6 | reports/coral-lagoon/desktop/coral-lagoon-desktop-summary.json |
| h03-high-focused | 59.96 | 3.81 | 1.831 | 591 | 856250 | 959.9 | reports/coral-lagoon/desktop/coral-lagoon-desktop-summary.json |
| h03-medium-focused | 59.99 | 3.72 | 1.421 | 602.75 | 855744 | 914.1 | reports/coral-lagoon/desktop/coral-lagoon-desktop-summary.json |
| h03-low-focused | 29.99 | 2.85 | 0.975 | 406.38 | 521736 | 923.8 | reports/coral-lagoon/desktop/coral-lagoon-desktop-summary.json |

Prior max-world (36 tiles, four-habitat fixture excluding H05):

- world-high-active-overview: fps 58.49, frame 11.95 ms, GPU 11.553 ms, calls 1192.63, triangles 3376460.5 (reports/world-scalability/desktop/world-high-active-overview.json)
- world-medium-active-overview: fps 58.86, frame 12.1 ms, GPU 11.637 ms, calls 1189.9, triangles 3372908.2 (reports/world-scalability/desktop/world-medium-active-overview.json)
- world-low-active-overview: fps 28.94, frame 18.32 ms, GPU 14.302 ms, calls 1203.86, triangles 3359628.86 (reports/world-scalability/desktop/world-low-active-overview.json)

## Limitations

- **desktopWindow:** Real Electron Desktop window is 460x430 CSS px at DPR1 (small corner diorama). To keep screenshots readable, the isolated staged PB_USER_DATA profile is seeded with a minimal synthetic v3 save whose onboarding is already done (zero points, zero creatures, zero added items, settings sound off); this only hides the first-run onboarding card and does not touch any real player save or UI source.
- **onboardingFixture:** The synthetic save is a UI fixture for screenshots/measurements, not a player save and not approval; raw selftest reports and logs are preserved in raw/.
- **onboardingOnlyWeather:** The Electron harness returns save:null whenever --weather is passed (ONLY_WEATHER), so the explicit h05-high-snow screenshot and the three world-lab-*-36 screenshots still show the pre-existing first-run onboarding card. Their WebGL/metrics remain valid (card is a DOM overlay); clean H05 screenshots for High/Medium/Low, caps, focus cycle, dusk and night use the isolated synthetic-save fixture.
- **worldLabLow:** Measured world-lab-low-36 reached only 20.37 fps against its 30 FPS target with a 73.329 ms GPU-timer average (vs prior 28.94 fps / 14.302 ms). Reported as a shortfall of the existing Low 36-tile configuration; the fixture excludes H05.
- **summaryAssembly:** 12 scenarios: h05-high-active, h05-high-focus-cycle, h05-dusk-hearth, h05-night-hearth, h05-high-snow and the three world-lab-*-36 runs were launched by this helper; h05-medium-active, h05-low-active, h05-high-cap30 and h05-medium-cap15 were recovered from their completed raw reports after an interrupted batch runner. Every entry maps to raw/<id>/report.json.
- **h05SoloOnly:** H05 is measured solo (9 tiles) in the Desktop window; the built-in --world=lab connected fixture is hard-wired to four default habitats (forest-glade, moonbell-springs, sakura-retreat, autumn-hollow), 36 tiles, and does not include Frostveil. The 36-tile runs here measure that existing fixture as actual max-world context, not a Frostveil-inclusive world.
- **weather:** H05 core runs omit --weather so the authored scene opens in winter at 15.8 h with weatherStart snow 0.5. h05-high-snow uses explicit --weather=snow (intensity 1.0) to exercise the shared preview override; world-lab runs use --weather=clear as in prior fixtures.
- **hearthVisuals:** Dusk/night screenshots at 19.4 h and 21.2 h are intended to expose the runtime hearth glow/flames/embers/smoke; agent screenshot inspection is provisional evidence, not human art approval.
- **packaged:** Electron 45.7.0 development runtime on built dist/, not a newly packaged portable exe.
