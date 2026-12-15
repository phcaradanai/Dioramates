# Hybrid trees: runtime GLB vs the original GLBs — baseline evidence (tag `legacy`)

Evidence, not approval. Everything below was observed in the product renderer (`PocketWorld`, the patched mesh shader, product lighting)
inside Electron 45.7 on `AMD Radeon(TM) 860M Graphics` (ANGLE/D3D11), this machine only.

## What was compared

| Name | Source |
|---|---|
| original | `assets/models_mesh/tree_vN.glb` (untouched), normalised exactly as `tools/trees/prep.mjs` does, drawn through the world's own mesh material |
| runtime | `public/assets/environment/tree-lab/tree_vN.runtime.glb`, the shipped lab baseline, drawn by the normal `mesh` representation |
| fidelity | `tree_vN.fidelity.glb` (lossless meshopt, original PNG bytes), same injection path as `original` |
| billboard / multiview / blend / layered / auto | the product representations with the legacy impostor atlases (`setRepresentation`) |

Legacy app snapshot: `reports/tmp/hybrid-fidelity/baseline-app` = working tree with `src/render/{visual,impostor,props}.ts` and
`src/studio/panels/hybrid.ts` restored from HEAD. Caveats: HEAD's `src/core/schema.ts` does not build (duplicate `const kebab`), so the working-tree
`schema.ts` is used; `materials.ts` and `world.ts` are the working-tree versions at snapshot time (they carry uncommitted cutaway/haze work).

Each tree is a solo scene (one meadow tile, the tree, no creatures, no scatter density change), clear weather, noon, time frozen, no simulation running.
Cameras are derived from each tree's bounds and are identical across variants. A background plate (tree hidden, same camera) gives the exact silhouette mask.

* Studio surface: 900 px square, pixel ratio 1, tier `high`, 31 views per variant (16 yaws at 22.5°, pitch 15/55/75 + top, zoom 2/4/8, foliage 30 %/10 % of tree height, trunk base, silhouette edge, wide edge, 3 cutaway views).
* Native surface: the packaged desktop shell (`dist` over `pb://`, frameless 460x430, tier `medium`), 11 views, production representations only (the original cannot be injected into the packaged app, so native compares to the runtime mesh).
* Cutaway: the product creature-focus uniforms (`uFocus`/`uFocusShape`, radius/softness/backing from `content/environment` camera.cutaway) driven by hand at a point on the trunk, because the solo scene has no creature. The same shader hole is applied to original, runtime and fidelity geometry.

## Verdict inputs: runtime.glb vs original (Studio, 31 views, tier high)

| Tree | Silhouette IoU (mean / min) | RMSE in union mask (mean / max, 0-255) | Fine-detail ratio (mean) | Triangles drawn per frame, runtime vs original* |
|---|---|---|---|---|
| v1 | 0.9965 / 0.9927 | 9.7 / 12.3 | 1.04 | 513 k vs 6.03 M |
| v2 | 0.9977 / 0.9944 | 8.2 / 14.9 | 1.01 | 513 k vs 6.03 M |
| v3 | 0.9959 / 0.9925 | 12.3 / 14.7 | 1.01 (one view 0.37) | 513 k vs 5.96 M |
| v4 | 0.9984 / 0.9966 | 7.2 / 9.3 | 0.98 | 513 k vs 6.03 M |

\* `renderer.info.render.triangles` includes the shadow passes (about 4 passes of the 1.5 M tree), not just the camera pass.

Seen in the sheets (`runtime-capture-legacy-studio-vN-{rotation,zoom,closeup,cutaway}.jpg`, rows `original`, `runtime`, `|runtime-original| x4`):

* At overview, all yaws and pitches, runtime and original are visually the same tree; the x4 difference image is thin outline lines on leaf boundaries only.
* Closeups at 30 % and 10 % of tree height (0.36 m across the view): colour, shading and leaf shapes match; the differences are leaf-outline shifts (the 12x coarser triangle size shows as a polygonal outline and a few-pixel silhouette shift) and a slight softening from 2048 px lossy WebP textures. Worst views by RMSE: `pitch15`, `edge`, `foliage10`, `cut-c` (up to 14.9).
* Cutaway views: runtime and original hole shapes are indistinguishable (IoU >= 0.994, RMSE 7.5-12.9).
* v3 `zoom8`: fine-detail ratio 0.37 with RMSE 1.7 (a very flat patch of the crown; the ratio is a ratio of very small energies, not a visible loss) [INFERENCE: not inspected further].

Reading: the shipped runtime GLBs are a close but not identical match: geometry within 0.8-2.7 mm mean surface deviation (Hausdorff 6-21 mm, see `runtime-asset-audit.json`), 92 % fewer triangles, textures at half resolution. They are fit as a fallback *where an approximate stand-in is acceptable* and are visibly not bit-faithful at leaf outlines under close zoom. They also carry `_WIND` + skin the originals do not. They are not "the original".

## fidelity.glb vs original (same world, same material)

IoU 1.0000 in every view of every tree, RMSE 0.04-0.08 (max 0.33; difference is 8-bit shader rounding from the changed vertex order only), detail ratio 0.9999-1.0, edge miss 0-0.0001, over 31 views x 4 trees. The fallback is a faithful stand-in for the original in the product renderer. Cost on the same renderer: it draws the same 6.0 M tris per frame as the original (about 12x the runtime GLB).

## Legacy impostors vs original (observed, to be compared again after the runtime lands)

* `billboard` shows one fixed frame at every yaw (by design). `multiview`/`blend`/`layered` follow yaw but are darker and greener than the lit mesh in the v1 rotation sheet (baked lighting, 16 azimuths, elevation 33 degrees). Silhouette IoU vs original: billboard 0.66-0.81, multiview/layered 0.77-0.86 in rotation views; RMSE 53-86 (dominated by the colour/light offset and silhouette).
* In closeups the impostors are visibly soft (about 2 cm per atlas pixel) and mismatched at silhouette edges; `layered`/`blend` leave residual impostor texels in the edge views.
* `auto` at the overview distance did not draw the plain mesh: the sheet shows a pale, partly transparent tree (cross-fade/dither state) while `renderer.info` reports the mesh triangle count; in closeups it equals the mesh (RMSE 7-13 to original). [INFERENCE: the overview `auto` frame is a mid-cross-fade state after 1.5 s of simulated camera time; not yet shown to be steady state.]
* Native shell (medium tier, 460x430): same pattern; impostor frames vs runtime mesh IoU 0.64-0.81, `auto` 0.90-0.91.

## Reproduce

```
node tools/production/hybrid-fidelity-capture.mjs --tag=legacy --app=reports/tmp/hybrid-fidelity/baseline-app --fidelity   # raw frames in reports/tmp (about 650 MB)
node tools/production/hybrid-fidelity-compare.mjs --tag=legacy                                                              # metrics + sheets (about 2 min)
node tools/production/hybrid-fidelity-capture.mjs --tag=after --app=. --fidelity   # after the runtime lands, then compare --tag=after
```

Files: `runtime-capture-legacy-metrics.json` (every view x variant), `runtime-capture-legacy-{studio,native}-vN-{rotation,zoom,closeup,cutaway}.jpg`, `runtime-asset-audit.json`, `runtime-baseline-snapshot.json`.

## Not measured

Frame time and load time were not measured (only triangle/draw-call/texture counts from `renderer.info` and the per-variant capture wall time, which includes PNG encoding and is not a GPU number). Steady-state `auto` and a real creature-driven cutaway were not captured.
