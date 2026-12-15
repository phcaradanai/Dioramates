# Desktop tree render verification

Captured through Electron DevTools from the production desktop page (`desktop.html`) in a disposable sandbox. One isolated scene per tree plus a ten-tree lineup; no working content or save was changed.

| Tree | Render | Wind motion | Console errors | Overall | Screenshot |
|---|---|---|---|---|---|
| v1 | PASS | FAIL (TreeMotion inactive) | PASS | FAIL | [v1.png](v1.png) |
| v2 | PASS | FAIL (TreeMotion inactive) | PASS | FAIL | [v2.png](v2.png) |
| v3 | PASS | FAIL (TreeMotion inactive) | PASS | FAIL | [v3.png](v3.png) |
| v4 | PASS | FAIL (TreeMotion inactive) | PASS | FAIL | [v4.png](v4.png) |
| cactus | PASS | FAIL (TreeMotion inactive) | PASS | FAIL | [cactus.png](cactus.png) |
| coconut | PASS | FAIL (TreeMotion inactive) | PASS | FAIL | [coconut.png](coconut.png) |
| dungeon | PASS | FAIL (TreeMotion inactive) | PASS | FAIL | [dungeon.png](dungeon.png) |
| grape | PASS | FAIL (TreeMotion inactive) | PASS | FAIL | [grape.png](grape.png) |
| hollow | PASS | FAIL (TreeMotion inactive) | PASS | FAIL | [hollow.png](hollow.png) |
| mushroom | PASS | FAIL (TreeMotion inactive) | PASS | FAIL | [mushroom.png](mushroom.png) |
| lineup | PASS | FAIL (TreeMotion inactive) | PASS | FAIL | [lineup.png](lineup.png) |

Whole-window two-frame pixel differences (JSON `changedPixelCount`) are diagnostic only; they include non-tree activity and are not treated as wind proof.

## Wind check

The desktop world baseline is inactive for **all** v1–v4 and the six additions: the shared `PocketWorld` path does not instantiate/update `TreeMotion`; `src/render/treeMotion.ts` is wired only by `TreeLabView`. Recipe-less runtime meshes render, but the desktop's existing tree-motion integration is absent across the baseline too. `src/world/world.ts:654` includes recipe-less visuals in the preload path; it does not add deformation. Per-tree desktop status above is therefore an honest FAIL for world wind, not a failure to load/render.

### Studio Tree Lab compatibility

Loaded each new runtime GLB with existing `TreeLabView.loadTree()` in processed mode. The view instantiated TreeMotion mode B, found the per-vertex `_wind` attribute, advanced simulation time, and produced different renderer-canvas frame hashes 700 ms apart.

| Tree | Motion mode | `_wind` vertices | Elapsed (before → after) | Frames differ | Screenshot |
|---|---|---:|---:|---|---|
| cactus | B | 110,616 | 0.770 → 1.488 s | PASS | [tree-lab-cactus.png](tree-lab-cactus.png) |
| coconut | B | 110,175 | 0.799 → 1.516 s | PASS | [tree-lab-coconut.png](tree-lab-coconut.png) |
| dungeon | B | 125,303 | 0.792 → 1.510 s | PASS | [tree-lab-dungeon.png](tree-lab-dungeon.png) |
| grape | B | 120,619 | 0.781 → 1.501 s | PASS | [tree-lab-grape.png](tree-lab-grape.png) |
| hollow | B | 114,760 | 0.783 → 1.502 s | PASS | [tree-lab-hollow.png](tree-lab-hollow.png) |
| mushroom | B | 111,891 | 0.783 → 1.519 s | PASS | [tree-lab-mushroom.png](tree-lab-mushroom.png) |

Baseline evidence: desktop captures v1–v4 have `treeMotionActive: false`, `renderPass: true`, and no console errors (see `desktopBaseline` in JSON). The six processed Tree Lab checks all pass compatibility; that is not evidence that desktop wind runs.

Exit codes: sandbox Vite build 0, desktop capture 0, `npm run typecheck` 0, `npx vitest run tests/hybrid.test.ts` 0.

