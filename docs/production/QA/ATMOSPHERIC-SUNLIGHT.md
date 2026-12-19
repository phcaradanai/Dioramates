# Orbital sunlight and atmospheric scattering QA

Status: Technical trial. Human visual review is pending.

## Render and controls

The desktop defaults to local system time. An explicit accelerated preference still uses the existing tray clock control. The artistic orbit crosses from world east to west around the authored transit time. Studio’s Light & Environment workspace can hold or scrub the clock, run the accelerated preview, show the solar and shadow directions, inspect scattering and view GPU time. Optional latitude and longitude are entered explicitly for the preview and held in memory. The calculation uses the local date and UTC offset. It never queries a location service. [NOAA solar position equations](https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF)

Sunlight below the horizon contributes zero direct light. Twilight blends continuously into the night palette. The night key can use the independent authored moon orbit. The solar and lunar states share the existing single directional shadow map, with only the active direction assigned to it. Ambient and emissive features still read at night. Inside Crystal Cavern, the habitat footprint blocks the shared direct key for land and water while preserving fill and local emissives. Surface sunlight and specular highlights come from the existing lit materials. Baked contact shading stays local and nondirectional.

The shadow map updates immediately on a meaningful direction or focus change, with a short maximum refresh interval for moving casters. Reduced buffers and per-habitat bounds limit atmospheric work. Space with zero desktop alpha stays clear. The green test uses an exact green plate behind the Electron canvas.

## References

- NOSTRA V52. The 21.19-second shader view shows a directional visibility march and the 27.24-second split shows the light-coverage buffer. The cloud and dust comparisons show when shafts appear and when the ground reads clearly. Dioramates uses its existing 3D comparison-depth map. [Reference study](../../techniques/analyses/2026-12-16-p0-p1-rendering-water.md#v52)
- In the local environment reel V50, the field moves through daylight, night and a softened twilight while cloud illumination evolves with the sky. The V67 forest study makes the scene readable through selective sunlit surfaces beside cool shade. Both are visual study material. [Environment lighting studies](../../techniques/analyses/2026-12-16-p1-art-color-lighting.md)

## Reproduce

Run `npm run build`, then `node tools/evidence/atmospheric-sunlight-e2e.mjs --cycle --habitats` from the repository root. The harness creates isolated disposable profiles. On the current Windows development Electron binary, adding the harness flag `--no-sandbox` was necessary for its low-integrity Playwright launch. This flag is confined to QA. The installed runtime and its sandbox configuration are outside this trial. Full still outputs can be moved with the `PB_ATMOSPHERE_REPORT` environment variable. The accelerated capture writes frame JPEGs under `reports/tmp/solar-cycle`.

The harness samples the built Electron runtime, including the default local clock, exact alpha, chroma green, static comparison hours, input-driven camera motion, cloud movement, and solo and connected GPU runs. The shadow-only occluder check repeats the same rays-only view with a duplicate tree caster on the shadow-only layer, so the changed light field cannot come from a different camera depth image. Graphics tests alternate disabled, active, active, disabled within each tier and collect GPU query and frame cadence data. These samples describe one machine and short warmed runs.

## Review evidence

- [Fixed-camera comparison board](../../../reports/production/atmospheric-sunlight/orbit-board.jpg)
- [Six tree and habitat renders](../../../reports/production/atmospheric-sunlight/tree-board.jpg)
- [Rays only](../../../reports/production/atmospheric-sunlight/solo/debug-rays.png) and [shadow information](../../../reports/production/atmospheric-sunlight/solo/debug-shadow.png)
- [Baseline Electron ribbons](../../../reports/production/atmospheric-sunlight/baseline/studio-golden.png) and [orbital golden hour](../../../reports/production/atmospheric-sunlight/solo/sky-golden.png)
- [Chroma-green sample](../../../reports/production/atmospheric-sunlight/solo/transparent-golden-chroma.png)
- [Raw measurements](../../../reports/production/atmospheric-sunlight/result.json)

An existing handoff bug let a Low or overview budget mask the original caster flags when a graphics change rebuilt scatter. The trial now refreshes scatter alone at that boundary. The same runtime sweep exposed a stale litter scan cursor when the surface grid shrank. The cursor wraps to the current grid before its next scan.

## Measured results

21 Electron checks passed on AMD Radeon 860M using ANGLE D3D11 at Max window size. The golden-hour comparison changed zero alpha pixels, preserved all 547,763 clear pixels and added zero pixels at the near-white threshold. The green plate stayed exact outside the original silhouette. The native runtime counted 15, 22, 30 and 61 FPS in short samples at the 15, 22, 30 and 60 FPS settings.

GPU times are the average of two per-run medians in each ABBA condition. The inactive rows register run-to-run variation. The full records include individual medians, P95, draw calls, casters and sampled frames.

| View | Quality | Scattering off | Scattering on | Pass |
| --- | --- | ---: | ---: | --- |
| Forest Glade | Low | 3.02 ms | 2.87 ms | Skipped |
| Forest Glade | Medium | 3.61 ms | 4.55 ms | Active |
| Forest Glade | High | 3.85 ms | 5.24 ms | Active |
| Connected overview | Low | 6.98 ms | 10.23 ms | Skipped |
| Connected overview | Medium | 9.56 ms | 8.86 ms | Skipped |
| Connected overview | High | 8.42 ms | 8.72 ms | Skipped |
| Connected local view | Low | 7.22 ms | 6.54 ms | Skipped |
| Connected local view | Medium | 7.22 ms | 8.10 ms | Active |
| Connected local view | High | 8.13 ms | 9.82 ms | Active |

The cycle contains 144 Electron frames, each ten in-game minutes apart. It records morning light arriving from the east, the shorter midday shadow, westward afternoon light, and zero direct solar irradiance at night. The camera and cloud clips use the same native viewport. They are archived with verified hashes outside Git in the local recovery folder for this trial.

The automated repository gate passed all 1,488 tests in 122 files. The production renderer build and production smoke passed. Studio’s clock scrub, changing angle readout, rays-only mode and GPU readout were also exercised in a browser session.

The older Studio composition proof reached its Golden Reach route assertion after the Vite harness was updated to resolve the current config factory. The route stopped 0.2983 m from its goal on the task branch and 0.2992 m on the local baseline at f516e61f. Both are outside that proof’s 0.15 m tolerance. The native connected lighting fixture and the production physics smoke passed separately.

## Remaining review

Fine canopy strands can reveal discrete shadow-map samples in the diagnostic view. Scattering and pollen are subject to the existing caster and overview budgets. Clear desktop pixels preserve their silhouette and the opaque Studio preview can show atmospheric light in the air beyond that silhouette. Review each tree profile and the final Studio appearance before human approval. A longer packaged soak and a separate low-end adapter run remain open.
