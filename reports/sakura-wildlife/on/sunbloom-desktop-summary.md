# Sunbloom Desert (H06) — real Electron Desktop runtime evidence

Generated: 2026-12-19T16:33:03.123Z (finished 2026-12-19T16:37:44.000Z)
Runtime: Electron dev runtime on built dist/ (node_modules/electron/dist/electron.exe + dist/); NOT a packaged portable exe (Electron 45.7.0)
Launch workaround: --no-sandbox (environment workaround; see header and tools/evidence/frostveil-desktop.mjs)
dist/desktop.html mtime: 2026-12-19T16:25:23.349Z
Stage directory: `C:\Users\phcar\AppData\Local\Temp\pb-sakura-wildlife-stage`; empty approved/ preflight created: false

All numbers below are copied programmatically from the measured raw reports by `tools/evidence/sunbloom-desktop.mjs`; raw JSON and screenshots are in `raw/` and `screenshots/`.

## Authored H06 opening (read from scene content)

- Scene: Sakura Retreat (sakura-retreat), status provisional, tiles 9, creatures 1.
- Atmosphere: defaultSeason —, startHour —, weatherStart —; windSand.density —, speed —, size —, colors —/—; marine.fish 4, speed 0.6; oasis water shallow —, deep —, foam —, causticStrength —, causticScale —.

## Source / build stability during the run

- All hashed inputs unchanged during run: **true**; changedFiles: none.
- Runtime/scene/build inputs unchanged during run: **true**; runtimeChangedFiles: none; non-runtime metadata changes: none.
- HEAD: `13da1a726bde4e15dcab545f718b5f27874bc8a0`; hashed inputs: 28. Start 2026-12-19T16:33:03.121Z; original run finished 2026-12-19T16:37:44.000Z; after-snapshot 2026-12-19T16:37:44.000Z.
- Worktree status at start: ## feat/habitat-wildlife |  M bible/06-motion-animation-vfx.md |  M bible/decisions/README.md |  M content/environment.json |  M content/scenes/sakura-retreat.json |  M reports/production/project-sync/runtime/alien-lunar-garden.png |  M reports/production/project-sync/runtime/alien-lunar-garden.thumb.png |  M reports/production/project-sync/runtime/autumn-hollow.png |  M reports/production/project-sync/runtime/autumn-hollow.thumb.png |  M reports/production/project-sync/runtime/capture.json |  M reports/production/project-sync/runtime/clockwork-botanical-garden.png |  M reports/production/project-sync/runtime/clockwork-botanical-garden.thumb.png |  M reports/production/project-sync/runtime/coral-lagoon.png |  M reports/production/project-sync/runtime/coral-lagoon.thumb.png |  M reports/production/project-sync/runtime/countryside-waterfall-village.png |  M reports/production/project-sync/runtime/countryside-waterfall-village.thumb.png |  M reports/production/project-sync/runtime/crystal-cavern.png |  M reports/production/project-sync/runtime/crystal-cavern.thumb.png |  M reports/production/project-sync/runtime/ember-valley.png |  M reports/production/project-sync/runtime/ember-valley.thumb.png |  M reports/production/project-sync/runtime/enchanted-twilight-forest.png |  M reports/production/project-sync/runtime/enchanted-twilight-forest.thumb.png |  M reports/production/project-sync/runtime/fantasy-tea-garden.png |  M reports/production/project-sync/runtime/fantasy-tea-garden.thumb.png |  M reports/production/project-sync/runtime/forest-glade.png |  M reports/production/project-sync/runtime/forest-glade.thumb.png |  M reports/production/project-sync/runtime/forgotten-hollow.png |  M reports/production/project-sync/runtime/forgotten-hollow.thumb.png |  M reports/production/project-sync/runtime/frostland-kingdom.png |  M reports/production/project-sync/runtime/frostland-kingdom.thumb.png |  M reports/production/project-sync/runtime/frostveil-village.png |  M reports/production/project-sync/runtime/frostveil-village.thumb.png |  M reports/production/project-sync/runtime/golden-oasis.png |  M reports/production/project-sync/runtime/golden-oasis.thumb.png |  M reports/production/project-sync/runtime/moonbell-springs.png |  M reports/production/project-sync/runtime/moonbell-springs.thumb.png |  M reports/production/project-sync/runtime/mossy-sanctuary.png |  M reports/production/project-sync/runtime/mossy-sanctuary.thumb.png |  M reports/production/project-sync/runtime/oasis-ruins-sanctuary.png |  M reports/production/project-sync/runtime/oasis-ruins-sanctuary.thumb.png |  M reports/production/project-sync/runtime/pastel-french-garden.png |  M reports/production/project-sync/runtime/pastel-french-garden.thumb.png |  M reports/production/project-sync/runtime/sakura-retreat.png |  M reports/production/project-sync/runtime/sakura-retreat.thumb.png |  M reports/production/project-sync/runtime/sunbloom-desert.png |  M reports/production/project-sync/runtime/sunbloom-desert.thumb.png |  M reports/production/project-sync/studio/crystal-cavern.png |  M reports/production/project-sync/studio/forest-glade.png |  M reports/production/project-sync/studio/proof.json |  M schemas/environment.schema.json |  M schemas/scene.schema.json |  M src/core/schema.ts |  M src/core/validate.ts |  M src/core/worldLayout.ts |  M src/desktop/main.ts |  M src/world/world.ts |  M tests/autumnHollow.test.ts | ?? bible/decisions/0085-habitat-wildlife.md | ?? reports/sakura-wildlife/ | ?? reports/visual-direction/all-scenes.html | ?? reports/visual-direction/scenes/ | ?? src/core/wildlife.ts | ?? src/render/wildlife.ts | ?? tests/wildlife.test.ts | ?? tools/evidence/sakura-wildlife-desktop.mjs.

## Raw report timestamps

- sakura-high-day: raw report at 2026-12-19T16:33:58.951Z UTC, exit 0, reportProduced true.
- sakura-medium-day: raw report at 2026-12-19T16:34:54.929Z UTC, exit 0, reportProduced true.
- sakura-high-dusk: raw report at 2026-12-19T16:35:50.840Z UTC, exit 0, reportProduced true.
- sakura-high-night: raw report at 2026-12-19T16:36:46.902Z UTC, exit 0, reportProduced true.
- sakura-close-day: raw report at 2026-12-19T16:37:43.419Z UTC, exit 0, reportProduced true.

## Desktop scenarios

| Scenario | Phase | Target | FPS | Frame ms | p95 ms | GPU ms | Calls | Triangles | Working set MB | JS heap MB | Flags |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| sakura-high-day | active | 60 | 59.8 | 6 | 8.8 | 14.481 | 420.63 | 880792 | 1276.8 | 87.01 | exit 0; errors 0; pageProblems 0 |
| sakura-medium-day | active | 60 | 59.84 | 6.91 | 11.09 | 9.673 | 381.75 | 877676 | 1218 | 81.6 | exit 0; errors 0; pageProblems 0 |
| sakura-high-dusk | active | 60 | 59.83 | 6.3 | 9.68 | 14.174 | 464.95 | 1745326 | 1322.3 | 107.47 | exit 0; errors 0; pageProblems 0 |
| sakura-high-night | active | 60 | 59.8 | 5.23 | 7.45 | 14.629 | 686.8 | 1745326 | 1318.7 | 107.78 | exit 0; errors 0; pageProblems 0 |
| sakura-close-day | active | 60 | 59.83 | 6.76 | 12.11 | 14.017 | 615.38 | 1682358 | 1276 | 84.17 | exit 0; errors 0; pageProblems 0 |

## Scenario notes

- **sakura-high-day** (55.4s, exit 0): Sakura Retreat solo, High graphics, 13.0 h midday, diorama framing, 460x430 DPR1, active phase. Wildlife counts from the working scene (dragonfly 2, frog 2, bee 3) and koi marine fish.
  - Screenshots: `screenshots/sakura-high-day--desktop-high.png`
- **sakura-medium-day** (55.2s, exit 0): Sakura Retreat solo, Medium graphics, 13.0 h midday, active phase.
  - Screenshots: `screenshots/sakura-medium-day--desktop-medium.png`
- **sakura-high-dusk** (55s, exit 0): Sakura Retreat, High, 19.4 h dusk: frogs stay out, dragonflies and bees are tucked away.
  - Screenshots: `screenshots/sakura-high-dusk--desktop-high.png`
- **sakura-high-night** (55.1s, exit 0): Sakura Retreat, High, 22.2 h night: day creatures hidden, frogs active.
  - Screenshots: `screenshots/sakura-high-night--desktop-high.png`
- **sakura-close-day** (55.7s, exit 0): Sakura Retreat solo, High graphics, 13.0 h midday, active phase, --view=close (closer camera on the pond and bridge) to read the wildlife larger than the corner-window framing allows.
  - Screenshots: `screenshots/sakura-close-day--desktop-high.png`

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

- **desktopWindow:** Real Electron Desktop window is 460x430 CSS px at DPR1 (corner diorama); wildlife is a few-pixel detail at this size.
- **onboardingFixture:** The synthetic save is a UI fixture for screenshots and measurements, not a player save and not approval.
- **wildlifeScope:** Measures Sakura Retreat solo only. Wildlife is authored for this habitat first; other habitats are not claimed.
- **packaged:** Electron 45.7.0 development runtime on built dist/, not a newly packaged portable exe.
