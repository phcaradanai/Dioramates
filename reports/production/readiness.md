# Production toolchain readiness

## Host and preservation

- Native Windows x64. Node 26.13.1, npm 11.20.0, OMP 19.4.11, Ego 0.6.4.33 with Chromium 158.0.8127.89, Blender 5.3 with bundled Python; AMD Radeon 860M, 16 logical CPUs, approximately 32 GiB RAM. WSL has only the Docker Desktop distribution; it is not part of the workflow.
- Existing OMP `balanced` preset, subscription authentication, memory settings and budget policy retained. `@default`/`@plan`/`@vision`: GPT Sol; `@task`: GLM; `@slow`: Sonnet; `@smol`: DeepSeek Flash. Two concurrent agents, one nesting level, no automatic credit redemption. A private temporary checkpoint retained the original HEAD, index, worktree changes and untracked project files before setup. No configuration backups or logs containing private configuration are shipped.
- No new runtime dependencies, external asset service, paid API, production asset, content change, game save migration or approval. Blender MCP and Playwright MCP are not enabled: the local headless CLI and existing Ego browser avoid additional listeners and duplicate runtimes. `package-lock.json` pins the local dev tools. `content/skills.json` pins the seven inspected skill sources; their vendored files and dependencies remain intact.

## Run it

From `Dioramates/`, with the existing OMP preset and Blender on the native Windows host:

```text
npm run production:setup
npm run production:smoke
npm run dev -- --host 127.0.0.1
npm run production:browser
npm run production:desktop
npm run check
```

Run the browser command in a second terminal while Vite is running. All generated assets, images, recordings and machine-readable results go to `reports/tmp/toolchain/`. Source and runtime GLBs are separate. The workflows and escalation boundaries are in [Bible chapter 14](../../bible/14-production-toolchain.md).

## Capability evidence

The files below are under `reports/tmp/toolchain/` unless linked otherwise. These are verification results, not artistic approvals.

| Capability | Result and evidence |
|---|---|
| Locked setup and discovery | `npm run production:setup` passed on native Windows. Health found all 10 specialists with valid entry skills and allowlists, and verified the hashes of all 64 pinned skills (`health.json`). See [Specialist smoke](#specialist-smoke) for roles invoked. |
| Editable Blender asset | `npm run production:smoke` passed. Blender saved and reopened `source.blend` with a live Geometry Nodes graph, cap bevel, shape keys and a two-slot action. It exported two meshes, including the 504-triangle baked cap. Re-import preserved both morph channels (Puff 1.00, Squash 0.35) and the authored loop. Ran `npm run production:assets -- angles reports/tmp/toolchain/source.blend` and inspected `asset-review.png`; solid, random-color and wire sheets are also available for the re-import. |
| GLB and optimization | `production:assets -- inspect`, `-- validate` and `-- optimize` ran. In the captured fixture, Meshopt reduced 413,488 bytes to 235,020 (43% smaller), kept 3,224 triangles and identical resting bounds (32.11 × 15.70 × 28.50 cm in Three.js, X/Y/Z). The separate 256 × 256 texture probe shrank from 1,760 PNG bytes to 88 lossless WebP bytes with identical decoded pixels. `assets.json` records mesh, material, skin, texture and clip checks. Blender's point scatter can change mesh counts on a fresh generation; comparisons use the same source export. |
| Real Three.js playback | `npm run production:browser` loaded both GLBs and played `bramblet_idle`. Zero matching-viewport pixels differed by more than 3/255 at either sampled pose; the moving pose itself differed from rest. Inspected `browser/asset-posed.png`; `browser/asset-motion.webm` records actual playback. |
| Physical controller and navigation | 16/16 fixture gates passed: solid blocking, grounded motion, unsupported falls, water rejection and obstacle avoidance across a tile seam. See [physics](#physics-and-navigation--verified). |
| Particle authoring | In real Studio, changed emission count from 32 to 16, sampled tick 15 (16 active, 3 draws, 2,752 triangles), saved a JSON recipe, reloaded it and matched rendered pixels. Playback expiry and manual clear returned to zero particles. `browser/particle-effect.png`, `browser/particle-recipe.json`, `browser/all.json`. |
| Composition | Captured and inspected disposable arrangements at 460 × 430, four placement methods × two tile extents × two cameras. `browser/composition-*.png`, `browser/all.json`; contact sheet below. |
| Actual runtime | Ego captured the real Studio Performance workspace with no browser errors. `npm run production:desktop` captured the actual Electron corner window and logged native diagnostics. See [runtime numbers](#runtime-numbers). |

Khronos validation reported zero errors. The rigged asset produced two warnings for skinned meshes nested under an identity parent, and Meshopt is not interpreted by the validator. The separate decoded inspection and real Three.js playback are required gates. Blender's re-import QA reports split vertices at rendered attribute seams; the editable source passed mesh QA. The lossless texture probe checked decoded pixels, not an in-game textured material.

## Composition evidence

[Rendered contact sheet](composition.webp). Columns: random, symmetric, golden-section and natural asymmetric. Rows: single diagonal, single reverse, connected diagonal, connected reverse. Every comparison holds the asset set, seed and lighting fixed for its tile extent. All 11 single-tile and 25 multi-tile props were placed, with the minimum 0.60 m approach preserved.

No single-tile candidate passed both visibility checks from both cameras: random hid the lantern on the diagonal; the other three hid all three creature sightlines from the reverse view. The connected symmetric and asymmetric layouts kept all three creature sightlines and the lantern visible in both views; the connected golden layout lost one creature sightline in reverse. These are repeatable diagnostics, not an artistic ranking. No production layout was changed or approved.

## Runtime numbers

Two consecutive clear-weather, medium-tier, 3-second active samples at 460 × 430. Frame CPU is update plus render, not the interval between presented frames. Desktop process CPU uses 100% for one logical core.

| Metric | Desktop run 1 | Desktop run 2 |
|---|---:|---:|
| FPS | 59.63 | 60.00 |
| Frame CPU, mean / p95 (ms) | 6.64 / 10.17 | 4.25 / 6.70 |
| GPU timer mean (ms) | 3.785 | 2.652 |
| Electron CPU / process RSS | 6.94% / 518.9 MB | 4.65% / 508.7 MB |
| Draw calls / triangles per frame, mean | 256.67 / 370,840 | 258.67 / 371,287 |
| JS heap | 31.17 MB | 29.20 MB |

`desktop.json`, `desktop-repeat.json` and `desktop-medium-clear.png`. In Studio at high tier, the sampled frame reported 587 draws, 704,277 triangles, 7.13 ms GPU and 50.4 MB heap (`browser/studio-performance.png`, `browser/all.json`). The desktop and Studio configurations differ. This is a short smoke baseline, not a performance improvement claim or soak test.

## Project checks

`npm test -- tests/composition.test.ts tests/nav.test.ts tests/skills.test.ts`: **36 passed**. `npm run skills:verify`: **64 pinned skills passed**. `npm run check` passed typecheck, content validation (0 errors, 25 warnings), content formatting and schema sync, then stopped at the existing stale `bible/04-tiles-objects.md#scene-layout` block. The two focused Bible assertions for that generated scene layout also failed. The setup did not regenerate the unrelated scene block.

## Specialist smoke

- `omp render-system --tool task` enumerates project roles; the health check also checks that OMP registers every allowlisted skill and that each agent's entry skill is in its allowlist.
- `omp -p --preset balanced --model openai-codex/gpt-6.2-sol --no-session --tools task --wait-async --max-time 75s --mode json`: a request to `technical-qa-engineer` read `skill://gamedev-verification` and ran `node --version` (v26.13.1) on the configured DeepSeek Flash role. The child completed; the outer CLI hit its deadline afterward. A separate `visual-qa-reviewer` request on the GPT Sol role opened the actual Blender contact sheet and described its overhead silhouette and six viewpoints; outer CLI exit 0. This demonstrates invocation and image delivery for representative roles, not that every model or assigned skill was executed.

## Physics and navigation — verified

`node tools/production/physics.ts` exited 0, **16/16 gates**. Two runs matched after removing the generation timestamp. The 60 Hz capsule stayed grounded 360/360 ticks on supported terrain (0.64 mm height spread) and stopped at 2.8799 m against the solid wall (2.88 m target; without the collider it reached 4.643 m). Walking off the ledge lost contact and fell under gravity. A direct pond command was denied; the bank-to-bank A* detour followed 12 dry cells, with 329/329 grounded physics ticks and no water samples. Across the seam the route followed its rock-avoidance path; minimum physical rock distance was approximately 0.625 m. `physics.json` contains thresholds, measurements and positive controls.

The fixture keeps water and step permissions in the existing grid and uses Rapier for physical movement. Recast was assessed from its documentation, not installed or executed. One-level autostep is configured but was not exercised; cross-platform bit-exactness was not tested.

## Deliberate exclusions

- Recast is not needed for the current metric tile grid and A*. The fixture does not change navigation or physical authority in the production world. Production tree silhouette and branching, creature originality and authored quality, physical prop collision, capability-gated water traversal and contact-driven impressions remain development work. The 100 cm creature cap still applies.
- The existing particle pool is sufficient for the isolated effect recipe; three.quarks and its separate editor are not dependencies. Renderer, content, scene, weather, saves and candidate policy are unchanged.
- Composition diagnostics measure clearance and visibility. They neither select an artistic winner nor approve a scene.
