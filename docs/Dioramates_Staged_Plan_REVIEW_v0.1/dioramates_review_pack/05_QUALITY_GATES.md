# 05 — Quality Gates & Evidence

A technical pass is necessary but insufficient. Visual/UX review is required per player-facing slice, not deferred until R11. Security and data safety cannot be waived to make a screen prettier.

| Gate | Evidence expected |
|---|---|
| G01 Functional | Integrated real-game loop, test logs |
| G02 Save | Old-save migration, crash/retry/recovery, no silent reset |
| G03 Economy | Actual catalog, seeded replayable simulation and approved config |
| G04 Gacha | Pity/exchange/ownership/transaction regression |
| G05 World | Capacity, mixed tiles, connected paths and navigation |
| G06 Living | Readable activity variety, event history, offline facts |
| G07 UX | Blind new-player test, real screen flow and accessibility/readability |
| G08 Art | Human approval of real screenshots/recording, not placeholder |
| G09 Performance | Frame time, CPU/GPU/RAM/VRAM, power and quality comparison |
| G10 Stability | Long-run logs, crashes and memory growth |
| G11 Update | Upgrade package and existing-save continuity |
| G12 Security | Public artifact excludes callable mock grants; negative tests |
| G13 Offline | No network requirement for installed core gameplay |
| G14 Release | Explicit Product Owner approval |

## Benchmark matrix

B01 9 tiles/1 creature; B02 9/3; B03 18/4 (Demo); B04 18/6; B05 27/9; B06 36/12 (EA); B07 36+ / 16–32 stress only. Low/Medium/High graphics independent of 30/60 FPS cap; unfocused 15/22/30/same and optional constant FPS. Foreground/unfocused/minimized; compare visual clarity and economy invariance. No fixed hardware budget until actual benchmarks justify it.

Real play sessions: 15 min, 1 h, 3 h, 8 h, 24 h. Simulated: offline 7d, progression 30d, 1y, 3y, 5y saves/migrations. Synthetic tests cannot replace live render/stability and human game-feel review. No published claims of pass without reproducible evidence.

## Phase sign-off rule

A phase can be recommended for acceptance only after its dependencies and scope are verified, technical evidence is available, visual criteria are met for visible work, unresolved blockers recorded, and integration/rollback reviewed. Human retains final art and release approval. R00 must establish actual baseline first.
