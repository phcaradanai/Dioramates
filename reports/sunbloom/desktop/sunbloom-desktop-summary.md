# Sunbloom Desert (H06) — real Electron Desktop runtime evidence

Generated: 2026-12-16T01:27:47.699Z (finished 2026-12-16T01:32:58.639Z)
Runtime: Electron dev runtime on built dist/ (node_modules/electron/dist/electron.exe + dist/); NOT a packaged portable exe (Electron 45.7.0)
Launch workaround: --no-sandbox (environment workaround; see header and tools/evidence/frostveil-desktop.mjs)
dist/desktop.html mtime: 2026-12-16T01:27:40.680Z
Stage directory: `C:\Users\phcar\AppData\Local\Temp\pb-sunbloom-desktop-stage`; empty approved/ preflight created: false

All numbers below are copied programmatically from the measured raw reports by `tools/evidence/sunbloom-desktop.mjs`; raw JSON and screenshots are in `raw/` and `screenshots/`.

## Authored H06 opening (read from scene content)

- Scene: Sunbloom Desert (sunbloom-desert), status provisional, tiles 9, creatures 1.
- Atmosphere: defaultSeason summer, startHour 16.25, weatherStart clear 0; windSand.density 36, speed 1, size 1, colors sun_dust_gold/sun_dust_peach; marine.fish 2, speed 0.65; oasis water shallow sun_oasis_shallow, deep sun_oasis_deep, foam sun_oasis_foam, causticStrength 0.42, causticScale 7.2.

## Source / build stability during the run

- All hashed inputs unchanged during run: **false**; changedFiles: `content/skills.json`, `content/techniques.json`.
- Runtime/scene/build inputs unchanged during run: **true**; runtimeChangedFiles: none; non-runtime metadata changes: `content/skills.json`, `content/techniques.json`.
- HEAD: `62163a6010bb8cb0f4b738e9f36a6ada99ee45ff`; hashed inputs: 26. Start 2026-12-16T01:27:47.697Z; original run finished 2026-12-16T01:32:58.639Z; after-snapshot 2026-12-16T01:36:14.337Z (provenance refreshed 2026-12-16T01:36:14.337Z from existing raw reports, no Electron rerun).
- Worktree status at start: ## feat/habitat-06-sunbloom-desert |  M bible/01-game-design.md |  M bible/03-geometry-material-color.md |  M bible/04-tiles-objects.md |  M bible/07-lighting-camera-environment.md |  M bible/12-world-scale.md |  M content/environment.json |  M content/materials.json |  M content/objects.json |  M content/palette.json |  M content/tiles.json |  M electron/main.cjs |  M schemas/scene.schema.json |  M src/core/content.ts |  M src/core/schema.ts |  M src/core/surfaces.ts |  M src/world/world.ts | ?? assets/environment/sunbloom/ | ?? content/scenes/sunbloom-desert.json | ?? public/assets/environment/sunbloom/ | ?? reports/sunbloom/ | ?? src/render/windSand.ts | ?? tests/sunbloom.test.ts | ?? tests/sunbloomRuntime.test.ts | ?? tools/assets/build_sunbloom_props.py | ?? tools/evidence/sunbloom-desktop.mjs | ?? tools/evidence/sunbloom-interchange-qa.mjs | ?? tools/evidence/sunbloom-studio.mjs.

## Raw report timestamps

- h06-high-active: raw report at 2026-12-16T01:28:11.349Z UTC, exit 0, reportProduced true.
- h06-medium-active: raw report at 2026-12-16T01:28:34.792Z UTC, exit 0, reportProduced true.
- h06-low-active: raw report at 2026-12-16T01:28:58.470Z UTC, exit 0, reportProduced true.
- h06-high-cap30: raw report at 2026-12-16T01:29:23.887Z UTC, exit 0, reportProduced true.
- h06-medium-cap15: raw report at 2026-12-16T01:29:49.739Z UTC, exit 0, reportProduced true.
- h06-high-focus-cycle: raw report at 2026-12-16T01:30:26.847Z UTC, exit 0, reportProduced true.
- h06-dusk: raw report at 2026-12-16T01:30:50.748Z UTC, exit 0, reportProduced true.
- h06-night: raw report at 2026-12-16T01:31:14.298Z UTC, exit 0, reportProduced true.
- h06-high-rain: raw report at 2026-12-16T01:31:37.920Z UTC, exit 0, reportProduced true.
- world-lab-high-36: raw report at 2026-12-16T01:32:05.438Z UTC, exit 0, reportProduced true.
- world-lab-medium-36: raw report at 2026-12-16T01:32:31.867Z UTC, exit 0, reportProduced true.
- world-lab-low-36: raw report at 2026-12-16T01:32:57.905Z UTC, exit 0, reportProduced true.

## Desktop scenarios

| Scenario | Phase | Target | FPS | Frame ms | p95 ms | GPU ms | Calls | Triangles | Working set MB | JS heap MB | Flags |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| h06-high-active | active | 60 | 59.95 | 5.31 | 7.92 | 4.896 | 496 | 1179198 | 1107.1 | 84.6 | exit 0; errors 0; pageProblems 0 |
| h06-medium-active | active | 60 | 59.96 | 5.7 | 8.44 | 4.348 | 496 | 1178878 | 1067.9 | 90.3 | exit 0; errors 0; pageProblems 0 |
| h06-low-active | active | 30 | 29.98 | 4.74 | 6.42 | 2.868 | 309 | 651666 | 1066.3 | 80.81 | exit 0; errors 0; pageProblems 0 |
| h06-high-cap30 | active | 30 | 29.94 | 6.07 | 8.47 | 5.198 | 496 | 1179198 | 1109 | 95.21 | exit 0; errors 0; pageProblems 0 |
| h06-medium-cap15 | active | 15 | 14.94 | 5.18 | 7.77 | 4.235 | 496 | 1178878 | 1067.1 | 93.01 | exit 0; errors 0; pageProblems 0 |
| h06-high-focus-cycle | active | 60 | 59.6 | 5.35 | 7.77 | 4.886 | 496 | 1179198 | 1107.4 | 86.93 | exit 0; errors 0; pageProblems 0 |
| h06-high-focus-cycle | unfocused | 22 | 21.63 | 6.03 | 8.43 | 6.86 | 496 | 1179198 | 1204 | 92.6 | exit 0; errors 0; pageProblems 0 |
| h06-high-focus-cycle | active | 60 | 59.63 | 4.9 | 6.87 | 4.378 | 496 | 1179198 | 1165.4 | 91.43 | exit 0; errors 0; pageProblems 0 |
| h06-dusk | active | 60 | 59.96 | 5.45 | 7.8 | 4.328 | 497 | 1179198 | 1094.8 | 74.81 | exit 0; errors 0; pageProblems 0 |
| h06-night | active | 60 | 59.96 | 5.2 | 7.24 | 4.755 | 481.13 | 1174622 | 1094 | 75.21 | exit 0; errors 0; pageProblems 0 |
| h06-high-rain | active | 60 | 59.98 | 5.77 | 9.16 | 4.344 | 479 | 1183582 | 1128.2 | 95.05 | exit 0; errors 0; pageProblems 0 |
| world-lab-high-36 | active | 60 | 59.36 | 15.05 | 18.61 | 10.511 | 1206.5 | 3418014 | 2568.3 | 156.04 | exit 0; errors 0; pageProblems 0 |
| world-lab-medium-36 | active | 60 | 59.97 | 11.86 | 14.88 | 10.941 | 1203.75 | 3393982 | 2528.3 | 154.14 | exit 0; errors 0; pageProblems 0 |
| world-lab-low-36 | active | 30 | 29.69 | 15.99 | 21.69 | 12.159 | 1140.63 | 3296296 | 2543.3 | 154.8 | exit 0; errors 0; pageProblems 0 |

## Scenario notes

- **h06-high-active** (22.1s, exit 0): Sunbloom Desert solo (9 tiles), High graphics via legacy tier mapping (focused 60 / unfocused 60 / Constant / Adaptive Graphics off), authored summer opening at startHour 16.25 with clear weather, windSand density 36 and marine fish 2, default diorama framing, 460x430 DPR1.
  - Screenshots: `screenshots/h06-high-active--desktop-high.png`
- **h06-medium-active** (22.1s, exit 0): Sunbloom Desert solo, Medium graphics, same authored summer/clear 16.25 h opening (windSand 36, marine 2) and diorama framing as h06-high-active.
  - Screenshots: `screenshots/h06-medium-active--desktop-medium.png`
- **h06-low-active** (22.3s, exit 0): Sunbloom Desert solo, Low graphics via legacy tier mapping (Low graphics / 30 focused / 30 unfocused / Constant / Adaptive Graphics off), same authored summer/clear 16.25 h opening (windSand 36, marine 2) and framing.
  - Screenshots: `screenshots/h06-low-active--desktop-low.png`
- **h06-high-cap30** (24.2s, exit 0): Sunbloom High graphics through real user performance settings with focused FPS cap 30, Constant background policy, Adaptive Graphics off; authored summer/clear 16.25 h opening retained.
  - Screenshots: `screenshots/h06-high-cap30--desktop-user.png`
- **h06-medium-cap15** (24.2s, exit 0): Sunbloom Medium graphics with user focused FPS cap 15, Constant background policy, Adaptive Graphics off; authored summer/clear 16.25 h opening retained.
  - Screenshots: `screenshots/h06-medium-cap15--desktop-user.png`
- **h06-high-focus-cycle** (35.6s, exit 0): Sunbloom High graphics via real user performance settings: focused 60 / unfocused 24, Adaptive background policy, Adaptive Graphics off. Built-in selftest sends real OS focus to a visible probe window for the unfocused phase then returns focus (active -> unfocused -> active).
  - Screenshots: `screenshots/h06-high-focus-cycle--desktop-user-unfocused.png`, `screenshots/h06-high-focus-cycle--desktop-user.png`
- **h06-dusk** (22.5s, exit 0): Dusk lighting at 19.4 h, High graphics, authored summer/clear opening (windSand 36, marine 2, oasis water profile); intended to show the Sun Temple / retreat warm light and low dunes at dusk.
  - Screenshots: `screenshots/h06-dusk--desktop-high.png`
- **h06-night** (22.2s, exit 0): Night lighting at 21.2 h, High graphics, authored summer/clear opening (windSand 36, marine 2, oasis water profile); intended to show warm doorway/retreat glow and the hidden oasis at night.
  - Screenshots: `screenshots/h06-night--desktop-high.png`
- **h06-high-rain** (22.4s, exit 0): Explicit Desktop preview override --weather=rain, High graphics (legacy non-perf path pre-settles world updates so rain/wetness is established before sampling). Exercises the shared rain + wet-surface path over H06 sand/oasis; the harness returns no saved profile in ONLY_WEATHER mode, so the pre-existing onboarding card may cover this screenshot while WebGL/metrics remain valid.
  - Screenshots: `screenshots/h06-high-rain--desktop-high-rain.png`
  - Surface: {"wetness":0.800446259443249,"water":0.035654634170766385,"snow":0,"leaves":0,"deformation":0}; events: {"rainHits":{"soil":0,"grass":0,"stone":8298,"water":762,"foliage":1556,"roof":0,"creature":0,"sand":18137},"step":0,"land":0,"rest":0,"splashes":0,"powder":0,"grass":0,"displaced":0}
- **world-lab-high-36** (26.2s, exit 0): Existing max supported connected fixture via Electron --world=lab = forest-glade + moonbell-springs + sakura-retreat + autumn-hollow (4 habitats, 36 tiles). It does NOT include H06 Sunbloom; --weather=clear and --framing=diorama match prior world evidence. High graphics.
  - Screenshots: `screenshots/world-lab-high-36--desktop-high-clear.png`
  - Surface: {"wetness":0,"water":0,"snow":0,"leaves":0.10898950191964651,"deformation":0.009935254940501181}; events: {"rainHits":{"soil":0,"grass":0,"stone":0,"water":0,"foliage":0,"roof":0,"creature":0,"sand":0},"step":88,"land":60,"rest":0,"splashes":0,"powder":0,"grass":120,"displaced":27}
- **world-lab-medium-36** (25s, exit 0): Existing max supported 36-tile World Lab fixture (forest, moonbell, sakura, autumn; no H06), clear preview, Medium graphics.
  - Screenshots: `screenshots/world-lab-medium-36--desktop-medium-clear.png`
  - Surface: {"wetness":0,"water":0,"snow":0,"leaves":0.08518539742618181,"deformation":0.011290662027022336}; events: {"rainHits":{"soil":0,"grass":0,"stone":0,"water":0,"foliage":0,"roof":0,"creature":0,"sand":0},"step":109,"land":73,"rest":0,"splashes":0,"powder":0,"grass":165,"displaced":46}
- **world-lab-low-36** (24.7s, exit 0): Existing max supported 36-tile World Lab fixture (forest, moonbell, sakura, autumn; no H06), clear preview, Low graphics.
  - Screenshots: `screenshots/world-lab-low-36--desktop-low-clear.png`
  - Surface: {"wetness":0,"water":0,"snow":0,"leaves":0.05573859158903627,"deformation":0.00425242916753632}; events: {"rainHits":{"soil":0,"grass":0,"stone":0,"water":0,"foliage":0,"roof":0,"creature":0,"sand":0},"step":61,"land":47,"rest":0,"splashes":0,"powder":0,"grass":88,"displaced":33}

## Prior H05 reference context (prior evidence, not re-measured here)

| Reference | Phase | FPS | Frame ms | GPU ms | Calls | Triangles | Working set MB | Source |
|---|---|---:|---:|---:|---:|---:|---:|---|
| h05-high-active | active | 59.98 | 6.8 | 7.331 | 383 | 1154082 | 1351.4 | reports/frostveil/desktop/frostveil-desktop-summary.json |
| h05-medium-active | active | 59.99 | 6.74 | 6.619 | 383 | 1150626 | 1313 | reports/frostveil/desktop/frostveil-desktop-summary.json |
| h05-low-active | active | 30 | 3.11 | 2.161 | 204 | 581536 | 1323.6 | reports/frostveil/desktop/frostveil-desktop-summary.json |
| h05-high-cap30 | active | 29.94 | 4.8 | 6.793 | 383 | 1154082 | 1333.2 | reports/frostveil/desktop/frostveil-desktop-summary.json |
| h05-medium-cap15 | active | 14.93 | 5.21 | 6.172 | 383 | 1150626 | 1313.4 | reports/frostveil/desktop/frostveil-desktop-summary.json |
| h05-high-focus-cycle | active | 54.97 | 4.81 | 10.799 | 383 | 1154082 | 1350.4 | reports/frostveil/desktop/frostveil-desktop-summary.json |
| h05-high-focus-cycle | unfocused | 21.83 | 5.23 | 7.861 | 383 | 1154082 | 1427.6 | reports/frostveil/desktop/frostveil-desktop-summary.json |
| h05-high-focus-cycle | active | 59.63 | 4.01 | 6.678 | 383 | 1154082 | 1387.7 | reports/frostveil/desktop/frostveil-desktop-summary.json |
| h05-dusk-hearth | active | 59.92 | 4.47 | 8.606 | 384 | 1154082 | 1352.6 | reports/frostveil/desktop/frostveil-desktop-summary.json |
| h05-night-hearth | active | 59.95 | 4.94 | 8.5 | 384 | 1154082 | 1355.7 | reports/frostveil/desktop/frostveil-desktop-summary.json |
| h05-high-snow | active | 59.97 | 5.49 | 9.759 | 383.25 | 1166882 | 1369.6 | reports/frostveil/desktop/frostveil-desktop-summary.json |

Prior max-world (36 tiles, four-habitat fixture excluding H06):

- world-high-active-overview: fps 58.49, frame 11.95 ms, GPU 11.553 ms, calls 1192.63, triangles 3376460.5 (reports/world-scalability/desktop/world-high-active-overview.json)
- world-medium-active-overview: fps 58.86, frame 12.1 ms, GPU 11.637 ms, calls 1189.9, triangles 3372908.2 (reports/world-scalability/desktop/world-medium-active-overview.json)
- world-low-active-overview: fps 28.94, frame 18.32 ms, GPU 14.302 ms, calls 1203.86, triangles 3359628.86 (reports/world-scalability/desktop/world-low-active-overview.json)

## Limitations

- **desktopWindow:** Real Electron Desktop window is 460x430 CSS px at DPR1 (small corner diorama). To keep screenshots readable, the isolated staged PB_USER_DATA profile is seeded with a minimal synthetic v3 save whose onboarding is already done (zero points, zero creatures, zero added items, settings sound off); this only hides the first-run onboarding card and does not touch any real player save or UI source.
- **onboardingFixture:** The synthetic save is a UI fixture for screenshots/measurements, not a player save and not approval; raw selftest reports and logs are preserved in raw/.
- **onboardingWeather:** The Electron harness returns save:null whenever --weather is passed (ONLY_WEATHER), so h06-high-rain and the three world-lab-*-36 screenshots still show the pre-existing first-run onboarding card. Their WebGL/metrics remain valid (card is a DOM overlay); clean H06 screenshots for High/Medium/Low, caps, focus cycle, dusk and night use the isolated synthetic-save fixture.
- **weather:** H06 core runs omit --weather, so the authored scene opens in summer, clear weather at 16.25 h with windSand 36, marine 2 and the oasis water profile from content/scenes/sunbloom-desert.json. h06-high-rain uses explicit --weather=rain (shared rain preview override); world-lab runs use --weather=clear as in prior fixtures.
- **h06SoloOnly:** H06 is measured solo (9 tiles) in the Desktop window; the built-in --world=lab connected fixture is hard-wired to four default habitats (forest-glade, moonbell-springs, sakura-retreat, autumn-hollow), 36 tiles, and does not include Sunbloom Desert. The 36-tile runs here measure that existing fixture as max-world context, not an H06-inclusive world.
- **atmosphereVisuals:** Dusk (19.4 h) and night (21.2 h) H06 screenshots are intended to expose the temple/retreat warm doorway light and oasis under darker lighting; agent screenshot inspection is provisional evidence, not human art approval.
- **rainCard:** h06-high-rain screenshot may carry the first-run onboarding card due to ONLY_WEATHER save:null; wet-surface and rain counters are read from the raw report when present.
- **packaged:** Electron 45.7.0 development runtime on built dist/, not a newly packaged portable exe.
