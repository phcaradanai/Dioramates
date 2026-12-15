# M04 · Physical World Foundation

Scope: existing forest and Curlet only. Shared Studio and Electron runtime; no art, weather, or save-format migration. See [Physical World](../../bible/15-physical-world.md) and [ADR 0025](../../bible/decisions/0025-shared-physical-world.md).

## Acceptance

- **Shipped forest:** direct capsule drives struck the tree trunk, rock cluster and mossy log without entering them. Curlet crossed raised and level tiles and the dry pond bank; removal of its supporting tile caused a fall. The pond denies entry by default; the explicit `wade` policy uses the bed below the water plane. Curlet measured **90 cm** standing/walking; its upright collision capsule is **56 cm** tall.
- **Studio:** a viewport click drove Curlet 0.66 m and stopped within 5 cm of the target. Changed the log from box to cylinder using the physical card, saved through the normal UI, and verified the collider after Studio reload and in the desktop host. The save used a disposable copy of canonical content. Live tests also relocated the log, rotated and swapped its tile, and changed tree and Curlet variants. The variants preserved collider, actor identity and position.
- **Rendered forest:** all three routes finished, with zero submerged or penetrating capsule samples in 1,596 simulation ticks. The original route crossed four tiles and 25 cm of elevation and recorded step contacts on the pond shelf. The test records the route and collider transforms in [forest.json](forest.json). See [Studio diagnostics](forest-physics.png), [clean presentation](forest-present.png), and [Curlet walking along the pond bank](forest-bank.png).
- **Native Electron:** [460 × 430 preview](desktop-medium-clear.png) and [3 s medium/active clear-weather sample](desktop.json): 59.6 FPS, 5.12 ms CPU frame work (1.20 ms simulation), 3.43 ms GPU, 253 draw calls, 365,546 triangles. This is a smoke measurement, not a long-run benchmark. The Vite build reports a 5.38 MB shared chunk that includes the compatibility WASM.
- **Checks:** 178 affected tests passed across 14 files. All [16 controller gates](physics.json) passed. Typecheck, format, generated schemas, Bible sync and all 64 skill registry hashes passed. Canonical validation reported zero errors, 340 walkable cells in one island, and 31 reachable walk-to points. Its 26 warnings concern existing behavior/economy and skill registry disclosures, not unresolved physical layout warnings.

The displayed art stays provisional. Simplified solids are not visual-mesh colliders; soft foliage remains traversable. Swimming is not implemented. No new weather responses or save-format changes were introduced.

## Reproduce

- `npm run production:physics` — reusable controller fixture.
- `npx vitest run tests/physicalWorld.test.ts tests/nav.test.ts tests/contact.test.ts tests/facing.test.ts` — shipped forest, navigation and real contact diagnostics.
- `npm run production:physical-world` — browser proof against disposable canonical content. Writes `reports/tmp/m04/`.
- `npm run production:desktop` — real Electron window. Writes `reports/tmp/toolchain/`.
